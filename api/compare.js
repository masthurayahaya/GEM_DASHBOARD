function compare({records, scenarios, year, indicators}) {
 if(!Array.isArray(records)||records.length===0||records.length>20000||!Array.isArray(scenarios)||scenarios.length!==3||new Set(scenarios).size!==3||!Array.isArray(indicators)||indicators.length===0||!/^\d{4}$/.test(String(year))) throw Error('Select a year and three distinct scenarios.');
 if(records.some(r=>!r || typeof r.scenario!=='string'||typeof r.indicator!=='string'||typeof r.unit!=='string'||typeof r.source!=='string'||!['absolute','percent_change'].includes(r.basis)||!(r.value===null || typeof r.value==='number' && Number.isFinite(r.value)))) throw Error('Dataset contains invalid records.');
 const keys=new Set();
 for(const r of records){const key=JSON.stringify([r.scenario,String(r.year),r.indicator]);if(keys.has(key))throw Error('Dataset contains duplicate observations.');keys.add(key);}
 const basis=records[0].basis;
 if(records.some(r=>r.basis!==basis))throw Error('Dataset contains mixed bases.');
 if(basis==='percent_change' && records.some(r=>!r.reference_scenario || r.reference_scenario!==scenarios[0] || r.unit!=='%'))throw Error('Select the reported reference as the baseline.');
 const results=indicators.map(indicator=>{
  const rows=scenarios.map((scenario,i)=>{
   let row=records.find(r=>r.scenario===scenario && String(r.year)===String(year) && r.indicator===indicator);
   if(!row && i===0 && basis==='percent_change' && records.some(r=>r.indicator===indicator && String(r.year)===String(year) && r.value!==null))row={scenario,indicator,year:String(year),value:0,unit:'%',source:'Reference scenario',assumptions:'Reference for the reported percentage changes.'};
   return row || {scenario,indicator,year:String(year),value:null,unit:null,source:null,assumptions:''};
  });
  const units=new Set(rows.filter(r=>r.unit).map(r=>r.unit));
  const incompatible=units.size>1;
  return {indicator,rows,incompatible,differences:rows.map((r,i)=>i===0||incompatible||rows[0].value===null||r.value===null?null:basis==='absolute'?r.value-rows[0].value:r.value)};
 });
 return {basis,scenarios,year:String(year),results};
}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Use POST.'});}
 try {return res.status(200).json(compare(req.body||{}));}
 catch(e){return res.status(400).json({error:e.message});}
};
module.exports.compare=compare;
