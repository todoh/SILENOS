// ETRS89 / UTM 30N. U follows the nave eastwards, V points uphill.
const C7=Math.cos(.335),S7=Math.sin(.335)
function world7(u,v){return [717.68+C7*u-S7*v,1585.9+S7*u+C7*v]}
function local7(x,z){return [(x-717.68)*C7+(z-1585.9)*S7,(z-1585.9)*C7-(x-717.68)*S7]}
const edge7=[[739,1471],[831,1491],[836,1532],[833,1572],[840,1612],[830,1692],[813,1752],[782,1810],[730,1866],[665,1896],[599,1887],[632,1860],[660,1852],[665,1819],[642,1803],[658,1745],[690,1754],[700,1726],[655,1704],[655,1656],[671,1620],[690,1565],[713,1519]]
function within7(x,z,r){
 let hit=false
 for(let i=0,j=r.length-1;i<r.length;j=i++){
 const [a,b]=r[j],[c,d]=r[i]
 if((b>z)!=(d>z)&&x<a+(z-b)*(c-a)/(d-b))hit=!hit
 }
 return hit
}
function park7(x,z){return x>=599&&x<=840&&z>=1471&&z<=1896&&within7(x,z,edge7)}
const pool7=parqueDatos[482][1],hard7=[]
function water7(x,z){return x>790&&x<832&&z>1640&&z<1723&&within7(x,z,pool7)}
function hill7(x,z,h){
 if(x<590||x>850||z<1450||z>1910)return h
 const [u,v]=local7(x,z)
 const blend=(a,b,t)=>a+(b-a)*Math.max(0,Math.min(1,t))
 if(v>=-97&&v<=39&&Math.abs(u)<34){
 const w=1-Math.max((Math.abs(u)-19)/13,(v-23)/16,(-v-86)/11,0)
 const ramp=48+Math.min(0,v+9)*.171
 const bed=Math.abs(u+2)<7.8&&v< -12&&v> -84
 const terrace=bed?48+Math.round((v+9)/2.12)*.3625:ramp
 h=blend(h,terrace,w)
 }
 if(x>780&&x<839&&z>1635&&z<1730){
 const f=1-Math.max(0,(Math.abs(x-808)-15)/11,(Math.abs(z-1682)-36)/10)
 h=blend(h,water7(x,z)?25.45:26.15,f)
 }
 return h
}
function solid7(x,z){
 if(!park7(x,z))return false
 if(water7(x,z))return true
 const [u,v]=local7(x,z)
 if(v>-.1&&v<19&&u> -14.6&&u<17.3||u>8.5&&u<14.1&&v> -3.4&&v<1)return true
 return hard7.some(([a,b,r])=>(x-a)**2+(z-b)**2<r*r)
}
