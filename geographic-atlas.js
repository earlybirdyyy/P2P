/* One WGS84 projection and explicit trust rules for public project locations. */
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./assets/vendor/d3-7.9.0/d3.min.js'):root.d3);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.AtlasGeo=api;
})(typeof window!=='undefined'?window:null,function(d3){
 'use strict';
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;
 function locationFor(p){
  const c=p.coordinates;
  if(c?.accuracy==='verified-site'&&c.approvedForPublication===true&&c.source&&c.verifiedAt&&valid([c.longitude,c.latitude]))return {coordinates:[c.longitude,c.latitude],accuracy:'verified-site',source:c.source};
  const r=p.reference;
  return r?.accuracy==='barangay-reference'&&r.approvedForPublication===true&&r.source&&r.verifiedAt&&valid(r.coordinates)?{...r,accuracy:'barangay-reference'}:null;
 }
 function validateProject(p,g){
  const errors=[],warnings=[],c=p.coordinates,point=locationFor(p),codes=p.psgc||{};
  const find=(level,code)=>g[level]?.features.find(f=>f.properties.psgc===code);
  const province=find('provinces',codes.province),municipality=find('municipalities',codes.municipality),barangay=find('barangays',codes.barangay);
  if(!province)errors.push('Unknown province PSGC');
  if(!municipality)errors.push('Unknown municipality PSGC');
  if(municipality&&municipality.properties.provinceCode&&municipality.properties.provinceCode!==codes.province)errors.push('Municipality hierarchy mismatch');
  if(barangay&&(barangay.properties.municipalityCode!==codes.municipality||barangay.properties.provinceCode!==codes.province))errors.push('Barangay hierarchy mismatch');
  if(p.reference&&(!valid(p.reference.coordinates)||!p.reference.source||!p.reference.verifiedAt))errors.push('Invalid or unsourced barangay reference');
  if(p.reference&&p.reference.approvedForPublication!==true)errors.push('Barangay reference requires publication approval');
  if(p.reference?.barangayCode&&p.reference.barangayCode!==codes.barangay)errors.push('Reference barangay code mismatch');
  if(p.reference&&valid(p.reference.coordinates)&&(!barangay||!d3.geoContains(barangay,p.reference.coordinates)))errors.push('Reference is outside its barangay');
  if(p.reference&&valid(p.reference.coordinates)&&province&&!d3.geoContains(province,p.reference.coordinates))errors.push('Reference is outside its province');
  if(c?.accuracy==='verified-site'&&(!valid([c.longitude,c.latitude])||c.approvedForPublication!==true||!c.source||!c.verifiedAt))errors.push('Verified site requires valid WGS84 coordinates, source, date and publication approval');
  if(c&&(c.latitude!==null||c.longitude!==null)&&c.accuracy!=='verified-site')errors.push('Entered site coordinates require verified-site status and publication review');
  if(point?.accuracy==='verified-site'){
   if(province&&!d3.geoContains(province,point.coordinates))warnings.push('Verified point disagrees with province boundary; review sources without moving the point');
   if(barangay&&!d3.geoContains(barangay,point.coordinates))warnings.push('Verified point disagrees with barangay boundary; review sources without moving the point');
  }
  return {errors,warnings};
 }
 const distance=(a,b)=>d3.geoDistance(a,b)*6371.0088;
 const vertices=f=>new Set((f.geometry.type==='Polygon'?f.geometry.coordinates:f.geometry.coordinates.flat()).flat().map(p=>p.map(n=>n.toFixed(5)).join(',')));
 function neighbors(selected,features,radiusKm=8){
  const center=d3.geoCentroid(selected),edges=vertices(selected);
  return features.filter(f=>f!==selected).map(feature=>({feature,km:distance(center,d3.geoCentroid(feature)),adjacent:[...vertices(feature)].some(v=>edges.has(v))})).filter(x=>x.adjacent||x.km<=radiusKm).sort((a,b)=>Number(b.adjacent)-Number(a.adjacent)||a.km-b.km);
 }
 function scaleFor(projection,width,height=600){
  const y=height-30,start=projection.invert([24,y]),edge=projection.invert([Math.min(width*.3,160)+24,y]);
  const available=distance(start,edge),power=10**Math.floor(Math.log10(available));
  const km=[1,2,5,10].map(n=>n*power).filter(n=>n<=available).at(-1)||power;
  let low=24,high=Math.min(width*.5,240)+24;
  for(let i=0;i<35;i++){const x=(low+high)/2;if(distance(start,projection.invert([x,y]))<km)low=x;else high=x;}
  const pixels=(low+high)/2-24;return {km,pixels,start,end:projection.invert([24+pixels,y])};
 }
 return {valid,locationFor,validateProject,distance,neighbors,scaleFor};
});
