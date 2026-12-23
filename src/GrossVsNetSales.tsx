import {useEffect,useMemo,useState} from 'react';
import {supabase} from './lib/supabase';
import {RefreshCw,Download,CalendarDays,Store as StoreIcon} from 'lucide-react';

type StoreRec={store_id:string;store_code:string;store_name:string;city:string|null};
type Sale={sold_at:string;store_id:string;gross_amount:number;discount_amount:number;tax_amount:number;net_amount:number};
const today=new Date();
const dateString=(d:Date)=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,10)};
const firstDay=new Date(today.getFullYear(),today.getMonth(),1);
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
export default function GrossVsNetSales({userId}:{userId:string}){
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
   const {data:saleRows,error:saleError}=await supabase.from('sales').select('sold_at,store_id,gross_amount,discount_amount,tax_amount,net_amount').in('store_id',filteredIds).eq('status','completed').gte('sold_at',from+'T00:00:00').lt('sold_at',toExclusive.toISOString());
   if(saleError)throw saleError;
   setSales((saleRows||[]) as Sale[]);
  }catch(e:any){setError(e.message||'Could not load report data.');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[userId,from,to,storeId]);
 const totals=useMemo(()=>sales.reduce((a,s)=>({gross:a.gross+Number(s.gross_amount||0),discount:a.discount+Number(s.discount_amount||0),tax:a.tax+Number(s.tax_amount||0),net:a.net+Number(s.net_amount||0),bills:a.bills+1}),{gross:0,discount:0,tax:0,net:0,bills:0}),[sales]);
 const monthly=useMemo(()=>{const map=new Map<string,{gross:number;net:number}>();sales.forEach(s=>{const k=s.sold_at.slice(0,7);const v=map.get(k)||{gross:0,net:0};v.gross+=Number(s.gross_amount||0);v.net+=Number(s.net_amount||0);map.set(k,v)});return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));},[sales]);
 const max=Math.max(1,...monthly.map(x=>Math.max(x[1].gross,x[1].net)));
 function exportCsv(){const rows=[['Date','Store ID','Gross Sales','Discount','Tax','Net Sales'],...sales.map(s=>[s.sold_at,s.store_id,s.gross_amount,s.discount_amount,s.tax_amount,s.net_amount])];const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='gross-vs-net-sales.csv';a.click();URL.revokeObjectURL(url);}
 return <div className="sales-report">
  <div className="report-toolbar"><div className="report-filters"><label><CalendarDays size={14}/> From <input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label><label><CalendarDays size={14}/> To <input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label><label><StoreIcon size={14}/> Store <select value={storeId} onChange={e=>setStoreId(e.target.value)}><option value="all">All my stores</option>{stores.map(s=><option key={s.store_id} value={s.store_id}>{s.store_code} — {s.store_name}</option>)}</select></label></div><div className="report-actions"><button className="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button><button className="primary" onClick={exportCsv} disabled={loading||!sales.length}><Download size={14}/> Export CSV</button></div></div>
  {error&&<div className="alert error">{error}</div>}
  <div className="sales-kpis">
   <div className="sales-kpi gross"><span>Gross Sales</span><strong>{loading?'…':money(totals.gross)}</strong><small>Before discounts</small></div>
   <div className="sales-kpi discount"><span>Total Discounts</span><strong>{loading?'…':money(totals.discount)}</strong><small>Discount value applied</small></div>
   <div className="sales-kpi tax"><span>Total Tax</span><strong>{loading?'…':money(totals.tax)}</strong><small>Tax amount recorded</small></div>
   <div className="sales-kpi net"><span>Net Sales</span><strong>{loading?'…':money(totals.net)}</strong><small>After discount + tax (stored net)</small></div>
  </div>
  <div className="report-chart-card"><div className="report-card-head"><div><h3>Gross vs Net Sales Trend</h3><p>Monthly totals for the selected period</p></div><div className="chart-legend"><span className="legend-gross"/> Gross <span className="legend-net"/> Net</div></div>
   {loading?<div className="chart-empty">Loading report data…</div>:monthly.length===0?<div className="chart-empty">No completed sales found for this period.</div>:<div className="monthly-chart">{monthly.map(([month,v])=><div className="month-column" key={month}><div className="bar-pair"><div className="bar gross-bar" style={{height:Math.max(3,v.gross/max*100)+'%'}} title={'Gross '+money(v.gross)}/><div className="bar net-bar" style={{height:Math.max(3,v.net/max*100)+'%'}} title={'Net '+money(v.net)}/></div><span>{new Date(month+'-01T00:00:00').toLocaleDateString('en-IN',{month:'short',year:'2-digit'})}</span></div>)}</div>}
  </div>
  <div className="report-card-head table-head"><div><h3>Sales Summary</h3><p>{loading?'Loading…':totals.bills.toLocaleString('en-IN')+' completed bills'}</p></div></div>
  <div className="report-table-wrap"><table className="report-table"><thead><tr><th>Period</th><th className="num">Gross Sales</th><th className="num">Discount</th><th className="num">Tax</th><th className="num">Net Sales</th></tr></thead><tbody>{monthly.map(([month,v])=><tr key={month}><td>{new Date(month+'-01T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</td><td className="num">{money(v.gross)}</td><td className="num">{money(sales.filter(s=>s.sold_at.slice(0,7)===month).reduce((a,s)=>a+Number(s.discount_amount||0),0))}</td><td className="num">{money(sales.filter(s=>s.sold_at.slice(0,7)===month).reduce((a,s)=>a+Number(s.tax_amount||0),0))}</td><td className="num">{money(v.net)}</td></tr>)}</tbody><tfoot><tr><th>Total</th><th className="num">{money(totals.gross)}</th><th className="num">{money(totals.discount)}</th><th className="num">{money(totals.tax)}</th><th className="num">{money(totals.net)}</th></tr></tfoot></table></div>
  <p className="report-note">Sales are limited to your assigned franchise stores and completed transactions. Gross, discount, tax and net figures use the corresponding values stored in the sales records.</p>
 </div>;
}
