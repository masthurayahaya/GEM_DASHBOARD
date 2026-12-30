const sampleIndicators = [
 ['GHG emissions','MtCO₂e','Climate mitigation','Annual greenhouse gas emissions'],
 ['System energy cost','RM bn','Energy affordability','Annual system-wide energy cost'],
 ['Real GDP','RM bn','Economic performance','GDP in constant prices'],
 ['Employment','thousand jobs','Employment','Total employment']
];
const names = ['Baseline','Solar expansion','Mixed renewables'];
const sample = {
 2030:[[100,82,89],[50,54,51],[1200,1215,1209],[820,832,null]],
 2035:[[96,72,81],[52,55,53],[1300,1322,1314],[850,870,null]]
};
const assumptions = ['Reference policy settings.','Faster utility-scale solar deployment.','A mix of renewable generation technologies.'];

function exampleRecords() {
 return Object.entries(sample).flatMap(([year, rows]) => rows.flatMap((values, i) =>
  values.map((value, j) => ({
   scenario: names[j], year, indicator: sampleIndicators[i][0], unit: sampleIndicators[i][1], value,
   source: 'Illustrative GEM scenario workbook', assumptions: assumptions[j], basis: 'absolute'
  }))));
}
if (typeof module !== 'undefined') module.exports = { names, sampleIndicators, exampleRecords };
