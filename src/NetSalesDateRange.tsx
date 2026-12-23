import {useEffect,useMemo,useState} from 'react';
import {supabase} from './lib/supabase';
import {RefreshCw,Download,CalendarDays,Store as StoreIcon} from 'lucide-react';

type StoreRec={store_id:string;store_code:string;store_name:string;city:string|null};
type Sale={sold_at:string;store_id:string;net_amount:number};
const today=new Date();
const dateString=(d:Date)=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,10)};
const firstDay=new Date(today.getFullYear(),today.getMonth(),1);
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
export default function NetSalesDateRange({userId}:{userId:string}){
 const [stores,setStores]=useState<StoreRec[]>([]),[sales,setSales]=useState<Sale[]>([]);
 const [from,setFrom]=useState(dateString(firstDay)),[to,setTo]=useState(dateString(today)),[storeId,setStoreId]=useState('all');
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{
   const {data:fu,error:fuError}=await supabase.from('franchise_users').select('franchise_id').eq('user_id',userId).eq('is_active',true);
   if(fuError)throw fuError;
   const franchiseIds=[...new Set((fu||[]).map(x=>x.franchise_id))];
   if(!franchiseIds.length){setStores([]);setSales([]);return;}
   const {data:links,error:linkError}=await supabase.from('franchise_stores').select('store_id').in('franchise_id',franchiseIds);
   if(linkError)throw linkError;
   const ids=[...new Set((links||[]).map(x=>x.store_id))];
   if(!ids.length){setStores([]);setSales([]);return;}
   const {data:storeRows,error:storeError}=await supabase.from('stores').select('store_id,store_code,store_name,city').in('store_id',ids).eq('is_active',true).order('store_name');
   if(storeError)throw storeError;
   setStores(storeRows||[]);
   const filteredIds=storeId==='all'?ids:[storeId];
   const toExclusive=new Date(to+'T00:00:00');toExclusive.setDate(toExclusive.getDate()+1);
   const {data:saleRows,error:saleError}=await supabase.from('sales').select('sold_at,store_id,net_amount').in('store_id',filteredIds).eq('status','completed').gte('sold_at',from+'T00:00:00').lt('sold_at',toExclusive.toISOString()).order('sold_at');
   if(saleError)throw saleError;
   setSales((saleRows||[]) as Sale[]);
  }catch(e:any){setError(e.message||'Could not load report data.');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[userId,from,to,storeId]);
 const totals=useMemo(()=>sales.reduce((a,s)=>({net:a.net+Number(s.net_amount||0),bills:a.bills+1}),{net:0,bills:0}),[sales]);
 const daily=useMemo(()=>{const map=new Map<string,{net:number;bills:number}>();sales.forEach(s=>{const k=s.sold_at.slice(0,10);const v=map.get(k)||{net:0,bills:0};v.net+=Number(s.net_amount||0);v.bills++;map.set(k,v)});return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));},[sales]);
 const max=Math.max(1,...daily.map(x=>x[1].net));
 function exportCsv(){const rows=[['Date','Store ID','Net Sales'],...sales.map(s=>[s.sold_at,s.store_id,s.net_amount])];const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='net-sales-date-range.csv';a.click();URL.revokeObjectURL(url);}
 return <div className="sales-report">
  <div className="report-toolbar"><div className="report-filters"><label><CalendarDays size={14}/> From <input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label><label><CalendarDays size={14}/> To <input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label><label><StoreIcon size={14}/> Store <select value={storeId} onChange={e=>setStoreId(e.target.value)}><option value="all">All my stores</option>{stores.map(s=><option key={s.store_id} value={s.store_id}>{s.store_code} — {s.store_name}</option>)}</select></label></div><div className="report-actions"><button className="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button><button className="primary" onClick={exportCsv} disabled={loading||!sales.length}><Download size={14}/> Export CSV</button></div></div>
  {error&&<div className="alert error">{error}</div>}
  <div className="sales-kpis net-sales-kpis"><div className="sales-kpi net"><span>Net Sales</span><strong>{loading?'…':money(totals.net)}</strong><small>Completed transactions in selected dates</small></div><div className="sales-kpi gross"><span>Completed Bills</span><strong>{loading?'…':totals.bills.toLocaleString('en-IN')}</strong><small>Transaction count</small></div><div className="sales-kpi tax"><span>Average Bill Value</span><strong>{loading?'…':money(totals.bills?totals.net/totals.bills:0)}</strong><small>Net sales ÷ completed bills</small></div></div>
  <div className="report-chart-card"><div className="report-card-head"><div><h3>Net Sales by Day</h3><p>Daily net sales within the selected date range</p></div></div>
   {loading?<div className="chart-empty">Loading report data…</div>:daily.length===0?<div className="chart-empty">No completed sales found for this period.</div>:<div className="daily-chart">{daily.map(([day,v])=><div className="daily-column" key={day}><div className="daily-bar-wrap"><div className="daily-bar" style={{height:Math.max(3,v.net/max*100)+'%'}} title={money(v.net)}/></div><span>{new Date(day+'T00:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short'})}</span></div>)}</div>}
  </div>
  <div className="report-card-head table-head"><div><h3>Daily Net Sales Summary</h3><p>{loading?'Loading…':totals.bills.toLocaleString('en-IN')+' completed bills across '+daily.length+' days'}</p></div></div>
  <div className="report-table-wrap"><table className="report-table"><thead><tr><th>Date</th><th className="num">Completed Bills</th><th className="num">Net Sales</th><th className="num">Average Bill Value</th></tr></thead><tbody>{daily.map(([day,v])=><tr key={day}><td>{new Date(day+'T00:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'})}</td><td className="num">{v.bills.toLocaleString('en-IN')}</td><td className="num">{money(v.net)}</td><td className="num">{money(v.bills?v.net/v.bills:0)}</td></tr>)}</tbody><tfoot><tr><th>Total</th><th className="num">{totals.bills.toLocaleString('en-IN')}</th><th className="num">{money(totals.net)}</th><th className="num">{money(totals.bills?totals.net/totals.bills:0)}</th></tr></tfoot></table></div>
  <p className="report-note">Sales are limited to your assigned franchise stores and completed transactions. Net sales use the stored net_amount from each sales record.</p>
 </div>;
}
