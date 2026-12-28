const p=require('./plans.json');for(const k in p)require('fs').writeFileSync('/tmp/'+k+'.json',JSON.stringify(p[k]))
