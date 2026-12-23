import {useEffect,useMemo,useState} from 'react';
import {supabase} from './lib/supabase';
import {RefreshCw,Download,CalendarDays,Store as StoreIcon,TrendingUp,TrendingDown} from 'lucide-react';
type ChartType='Bar'|'Line';

type StoreRec={store_id:string;store_code:string;store_name:string;city:string|null};
type Sale={sale_id:string;sold_at:string;store_id:string;net_amount:number};
const now=new Date();
const monthString=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
const monthLabel=(key:string)=>new Date(key+'-01T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
export default function NetSalesMoM({userId}:{userId:string}){
 const [stores,setStores]=useState<StoreRec[]>([]),[sales,setSales]=useState<Sale[]>([]);
 const [month,setMonth]=useState(monthString(now)),[storeId,setStoreId]=useState('all');
 const [chartType,setChartType]=useState<ChartType>('Bar');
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
   const [year,mon]=month.split('-').map(Number);
   const historyStart=new Date(year,mon-13,1);
   const endExclusive=new Date(year,mon,1);
   const filteredIds=storeId==='all'?ids:[storeId];
   // Supabase/PostgREST defaults to a maximum of 1,000 rows per response.
   // Fetch all pages so the monthly totals aren't silently based on the earliest
   // 1,000 sales in the selected history window.
   const allSaleRows:Sale[]=[];
   const pageSize=1000;
   for(let offset=0;;offset+=pageSize){
    const {data:saleRows,error:saleError}=await supabase.from('sales').select('sale_id,sold_at,store_id,net_amount').in('store_id',filteredIds).eq('status','completed').gte('sold_at',historyStart.toISOString()).lt('sold_at',endExclusive.toISOString()).order('sold_at',{ascending:true}).order('sale_id',{ascending:true}).range(offset,offset+pageSize-1);
    if(saleError)throw saleError;
    const page=(saleRows||[]) as Sale[];
    allSaleRows.push(...page);
    if(page.length<pageSize)break;
   }
   setSales(allSaleRows);
  }catch(e:any){setError(e.message||'Could not load report data.');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[userId,month,storeId]);
 const monthly=useMemo(()=>{const map=new Map<string,{net:number;bills:number}>();sales.forEach(s=>{const k=s.sold_at.slice(0,7);const v=map.get(k)||{net:0,bills:0};v.net+=Number(s.net_amount||0);v.bills++;map.set(k,v)});return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));},[sales]);
 const current=monthly.find(([k])=>k===month)?.[1]||{net:0,bills:0};
 const [year,mon]=month.split('-').map(Number);const previousKey=monthString(new Date(year,mon-2,1));
 const previous=monthly.find(([k])=>k===previousKey)?.[1]||{net:0,bills:0};
 const delta=current.net-previous.net,changePct=previous.net?delta/previous.net*100:(current.net?100:0);
 const max=Math.max(1,...monthly.map(x=>x[1].net));
 function exportCsv(){const rows=[['Month','Completed Bills','Net Sales'],...monthly.map(([k,v])=>[k,v.bills,v.net])];const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='net-sales-mom.csv';a.click();URL.revokeObjectURL(url);}
 return <div className="sales-report">
  <div className="report-toolbar"><div className="report-filters"><label><CalendarDays size={14}/> Month <input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><label><StoreIcon size={14}/> Store <select value={storeId} onChange={e=>setStoreId(e.target.value)}><option value="all">All my stores</option>{stores.map(s=><option key={s.store_id} value={s.store_id}>{s.store_code} — {s.store_name}</option>)}</select></label></div><div className="report-actions"><button className="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button><button className="primary" onClick={exportCsv} disabled={loading||!sales.length}><Download size={14}/> Export CSV</button></div></div>
  {error&&<div className="alert error">{error}</div>}
  <div className="sales-kpis net-sales-kpis"><div className="sales-kpi net"><span>Selected Month Net Sales</span><strong>{loading?'…':money(current.net)}</strong><small>{monthLabel(month)} · {current.bills.toLocaleString('en-IN')} completed bills</small></div><div className="sales-kpi gross"><span>Previous Month Net Sales</span><strong>{loading?'…':money(previous.net)}</strong><small>{monthLabel(previousKey)} · {previous.bills.toLocaleString('en-IN')} completed bills</small></div><div className={delta>=0?'sales-kpi net':'sales-kpi discount'}><span>Month-over-Month Change</span><strong>{loading?'…':(delta>=0?'+':'−')+money(Math.abs(delta))}</strong><small>{loading?'':(delta>=0?<TrendingUp size={12} style={{display:'inline'}}/>:<TrendingDown size={12} style={{display:'inline'}}/>)} {loading?'':(changePct>=0?'+':'')+changePct.toFixed(1)+'% vs previous month'}</small></div></div>
  <div className="report-chart-card"><div className="report-card-head"><div><h3>Monthly Net Sales Trend</h3><p>Selected month and up to 12 preceding months</p></div><label className="chart-type-filter">Graph Type <select value={chartType} onChange={e=>setChartType(e.target.value as ChartType)}><option value="Bar">Bar</option><option value="Line">Line</option></select></label></div>
   {loading?<div className="chart-empty">Loading report data…</div>:monthly.length===0?<div className="chart-empty">No completed sales found for this period.</div>:chartType==='Bar'?<div className="daily-chart">{monthly.map(([key,v])=><div className="daily-column" key={key}><div className="daily-bar-wrap"><div className="daily-bar" style={{height:Math.max(3,v.net/max*100)+'%'}} title={money(v.net)}/></div><span>{new Date(key+'-01T00:00:00').toLocaleDateString('en-IN',{month:'short',year:'2-digit'})}</span></div>)}</div>:<div className="mom-line-chart"><svg viewBox="0 0 1000 300" role="img" aria-label="Monthly net sales line chart" preserveAspectRatio="none"><polyline points={monthly.map(([key,v],i)=>{const x=monthly.length===1?500:40+i*920/(monthly.length-1);const y=260-v.net/max*220;return x+','+y}).join(' ')} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{monthly.map(([key,v],i)=>{const x=monthly.length===1?500:40+i*920/(monthly.length-1);const y=260-v.net/max*220;return <circle key={key} cx={x} cy={y} r="5" fill="currentColor"><title>{monthLabel(key)}: {money(v.net)}</title></circle>})}</svg><div className="mom-line-labels">{monthly.map(([key])=><span key={key}>{new Date(key+'-01T00:00:00').toLocaleDateString('en-IN',{month:'short',year:'2-digit'})}</span>)}</div></div>}
  </div>
  <div className="report-card-head table-head"><div><h3>Month-over-Month Summary</h3><p>{loading?'Loading…':monthly.length+' monthly periods'}</p></div></div>
  <div className="report-table-wrap"><table className="report-table"><thead><tr><th>Month</th><th className="num">Completed Bills</th><th className="num">Net Sales</th><th className="num">Change vs Previous Month</th><th className="num">Change %</th></tr></thead><tbody>{monthly.map(([key,v],i)=>{const prev=monthly[i-1]?.[1];const d=prev?v.net-prev.net:null;const pct=prev?.net?((v.net-prev.net)/prev.net*100):null;return <tr key={key}><td>{monthLabel(key)}{key===month?' · Selected':''}</td><td className="num">{v.bills.toLocaleString('en-IN')}</td><td className="num">{money(v.net)}</td><td className="num">{d===null?'—':(d>=0?'+':'−')+money(Math.abs(d))}</td><td className="num">{pct===null?'—':(pct>=0?'+':'')+pct.toFixed(1)+'%'}</td></tr>})}</tbody></table></div>
  <p className="report-note">Month-over-month change compares selected month net sales with the immediately preceding calendar month. Sales are limited to your assigned franchise stores and completed transactions; net sales use stored net_amount.</p>
 </div>;
}
