'use client';
import { useState } from 'react';
import { FileUp } from 'lucide-react';
import { parseStatement, readCsv, statementMatches, suggestedDecision, type Columns, type DateFormat, type StatementRow } from '@/imports/statement';
import { defaultAccounts, type Kind } from '@/lib/ledger';
import { suggestCategory } from '@/lib/personal';
import { chooseBackupFile, isPhoneApp, saveExport } from '@/lib/client-data';
import type { Ctx } from '../tracker';
import { kindLabel, money } from './kit';

type Choice={decision:'add'|'link'|'skip';matchId:string;kind:Kind;category:string;destination:string};
export function StatementPage({ctx}:{ctx:Ctx}){
  const [text,setText]=useState(''),[headers,setHeaders]=useState<string[]>([]),[columns,setColumns]=useState<Columns>({date:0,description:1,debit:2,credit:3,reference:4});
  const [dragging,setDragging]=useState(false),[account,setAccount]=useState(''),[format,setFormat]=useState<DateFormat>('ISO'),[rows,setRows]=useState<StatementRow[]>([]),[choices,setChoices]=useState<Record<string,Choice>>({}),[error,setError]=useState(''),[done,setDone]=useState('');
  const accounts=[...new Set([...defaultAccounts,...ctx.data.transactions.flatMap(t=>[t.account,t.destination]).filter(Boolean)])];
  async function pick(file?:File){if(!file)return;if(file.size>1_000_000){setError('Choose a CSV under 1 MB.');return;}load(await file.text());}
  function load(value:string){try{const grid=readCsv(value);setHeaders(grid[0]);setText(value);setRows([]);setDone('');setError('');}catch(e){setError((e as Error).message);}}
  function preview(){try{
    const all=parseStatement(text,columns,account,format),seen=new Set(ctx.data.imports?.seen||[]),fresh=all.filter(r=>!seen.has(r.key));
    const next:Record<string,Choice>={};
    for(const row of fresh){const matches=statementMatches(row,ctx.data),kind=row.direction==='debit'?'expense':'income';
      next[row.key]={...suggestedDecision(row,matches),kind,category:suggestCategory(row.description,ctx.data.transactions,ctx.data.categories,kind)||'',destination:''};}
    setRows(fresh);setChoices(next);setError('');const left=all.length-fresh.length;setDone(`${fresh.length} row${fresh.length===1?'':'s'} to review.${left?` ${left} already imported, left out.`:''}`);
  }catch(e){setError((e as Error).message);}}
  function patch(key:string,value:Partial<Choice>){setChoices(c=>({...c,[key]:{...c[key],...value}}));}
  async function save(){
    const items=rows.map(row=>{const c=choices[row.key];return {row,decision:c.decision,matchId:c.matchId,entry:{kind:c.kind,category:c.category||null,destination:c.destination,splitCount:1,oneTime:false,note:'Imported from bank CSV',scope:'personal'}};});
    if(await ctx.mutate({action:'statement-import',items},'Statement review saved')){setRows([]);setDone('Saved. Added entries are editable in Activity. Linked rows keep your existing categories and splits.');}
  }
  return <div className="statement-import">
    <section className="card setup"><h2>Import a bank statement</h2><p>Download your statement from net banking as a CSV and choose it here. You check every row before it is added, and PaiPai flags payments you already have.</p>
      {isPhoneApp()?<button className="btn primary" onClick={async()=>{try{const value=await chooseBackupFile();if(value)load(value);}catch(e){setError((e as Error).message);}}}>Choose statement CSV</button>:<label className={`drop${dragging?' over':''}`} onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);pick(e.dataTransfer.files[0]);}}>
        <FileUp size={22}/><strong>Drop your statement CSV here</strong><small>or click to choose a file</small>
        <input type="file" accept=".csv,text/csv" className="sr-only" aria-label="Statement CSV" onChange={e=>pick(e.target.files?.[0])}/></label>}
      <p className="muted">Read on this device. The CSV needs a header row and separate debit and credit columns. <button type="button" className="link" onClick={()=>saveExport('paipai-statement-template.csv','text/csv','Date,Description,Debit,Credit,Reference\r\n2026-10-28,Example grocery,450,,EXAMPLE001\r\n')}>Get a template</button></p>
      <details className="paste-csv"><summary>Paste CSV text instead</summary><label className="field"><span>CSV text</span><textarea aria-label="Paste statement CSV" rows={4} maxLength={1000000} value={text} onChange={e=>{setText(e.target.value);setHeaders([]);setRows([]);setDone('');}}/></label>
      <button className="btn ghost block" disabled={!text.trim()} onClick={()=>load(text)}>Read CSV columns</button></details>
    </section>
    {!!headers.length&&!rows.length&&<section className="card setup"><h3>Map your statement</h3>
      <label className="field"><span>Statement account</span><input list="statement-accounts" value={account} maxLength={100} placeholder="ICICI Savings ••1234" onChange={e=>setAccount(e.target.value)}/></label>
      <datalist id="statement-accounts">{accounts.map(a=><option key={a} value={a}/>)}</datalist>
      <label className="field"><span>Date format</span><select value={format} onChange={e=>setFormat(e.target.value as DateFormat)}><option value="ISO">YYYY-MM-DD</option><option value="DMY">DD/MM/YYYY</option><option value="MDY">MM/DD/YYYY</option></select></label>
      {(Object.keys(columns) as (keyof Columns)[]).map(key=><label className="field" key={key}><span>{key[0].toUpperCase()+key.slice(1)} column</span><select value={columns[key]} onChange={e=>setColumns(c=>({...c,[key]:Number(e.target.value)}))}>{key==='reference'&&<option value={-1}>None</option>}{headers.map((h,i)=><option key={i} value={i}>{i+1}. {h||'(empty header)'}</option>)}</select></label>)}
      <button className="btn primary block" disabled={ctx.busy||!account.trim()} onClick={preview}>Preview statement</button>
    </section>}
    {error&&<p className="banner error" role="alert">{error}</p>}{done&&<p className="banner" role="status">{done}</p>}
    {!!rows.length&&<><p className="foot-note">Rows with the same bank reference as an entry start as Link; other possible matches start as Skip. Choose Link to count a payment once, Add for a separate payment, or Skip to remember it without adding. Check salary, refunds, own-account transfers and credit-card bills carefully.</p>
      <div className="stack">{rows.map(row=>{const c=choices[row.key],matches=statementMatches(row,ctx.data),catKind=c.kind==='refund'?'expense':c.kind,categorized=['expense','income','refund','savings'].includes(c.kind);
        return <article className="card setup" key={row.key} aria-label={`Statement row ${row.line}`}><div className="spread"><h3>{row.description}</h3><b>{row.direction==='credit'?'+':'−'}{money(row.amount)}</b></div><p>{row.date} · {row.account}{row.reference?` · Ref ${row.reference}`:''}</p>
          <label className="field"><span>Decision</span><select value={c.decision} onChange={e=>patch(row.key,{decision:e.target.value as Choice['decision']})}><option value="add">Add as a separate entry</option>{matches.length>0&&<option value="link">Link to an existing entry</option>}<option value="skip">Skip this row</option></select></label>
          {matches.length>0&&<p className="note warn">{matches.length} possible match{matches.length===1?'':'es'} by account, direction, amount and date. Confirm using the reference and description.</p>}
          {c.decision==='link'&&<label className="field"><span>Existing entry</span><select value={c.matchId} onChange={e=>patch(row.key,{matchId:e.target.value})}>{matches.map(t=><option key={t.id} value={t.id}>{t.date} · {t.description} · {money(t.amount)}{t.bankReference?` · Ref ${t.bankReference}`:''}</option>)}</select></label>}
          {c.decision==='add'&&<><label className="field"><span>Type</span><select value={c.kind} onChange={e=>patch(row.key,{kind:e.target.value as Kind,category:''})}>{(row.direction==='credit'?['income','refund','transfer','card_payment']:['expense','savings','transfer','card_payment','deposit']).map(k=><option key={k} value={k}>{kindLabel[k]||k}</option>)}</select></label>
            {categorized&&<label className="field"><span>Category</span><select value={c.category} onChange={e=>patch(row.key,{category:e.target.value})}><option value="">Choose category</option>{ctx.data.categories.filter(cat=>cat.kind===catKind).map(cat=><option key={cat.name}>{cat.name}</option>)}</select></label>}
            {['transfer','card_payment'].includes(c.kind)&&<label className="field"><span>{row.direction==='credit'?'From account':'To account'}</span><input list="statement-accounts" maxLength={100} value={c.destination} onChange={e=>patch(row.key,{destination:e.target.value})}/></label>}
          </>}
        </article>;})}</div>
      <div className="btn-row"><button className="btn ghost" onClick={()=>setRows([])}>Back to mapping</button><button className="btn primary" disabled={ctx.busy} onClick={save}>Save reviewed statement</button></div></>}
  </div>;
}
