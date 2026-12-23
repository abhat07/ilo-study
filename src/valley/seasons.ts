/** Calendar events that bring an animal when enough daily goals are completed. */
import { DAILY_GOAL } from '../engine/streak';

const DAY=86_400_000;
const FULL_MOON_REF=Date.UTC(2000,0,21,4,40);
const SYNODIC=29.530588853*DAY;
export type SeasonEffect='spawn'|'glow'|'bursts'|'exam';
export interface SeasonEvent {
 id:string; name:string; desc:string; from:number; to:number; effect:SeasonEffect; /** a particular animal; otherwise any that is ready */ visitor?:string; need:number;
}
const midnight=(t:number)=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime();};
const day=(y:number,m:number,d:number)=>new Date(y,m,d).getTime();
const addDays=(t:number,n:number)=>{const d=new Date(t);d.setDate(d.getDate()+n);return d.getTime();};

/** Full moons (local midnight of the day they fall on) during a month. */
export function fullMoonsIn(year:number,month:number):number[]{
 const start=day(year,month,1),end=day(year,month+1,1);
 let k=Math.floor((start-FULL_MOON_REF)/SYNODIC);const out:number[]=[];
 for(let t=FULL_MOON_REF+k*SYNODIC;t<end;t=FULL_MOON_REF+(++k)*SYNODIC)if(t>=start)out.push(midnight(t));
 return out;
}

/** Events in a calendar year, plus an exam event for each exam date. */
export function eventsFor(year:number,exams:{short:string;at:number}[]=[]):SeasonEvent[]{
 const out:SeasonEvent[]=[];
 for(const month of [10,11]) for(const fm of fullMoonsIn(year,month)) out.push({
  id:`meteor-${year}-${month+1}`,name:'Meteor shower',
  desc:'A late-year meteor shower crosses the clear sky; keep your daily goal going to welcome a visitor.',
  from:addDays(fm,3),to:addDays(fm,7),effect:'spawn',need:3,
 });
 out.push({
  id:`aurora-${year}`,name:'Aurora over the polar forest',
  desc:'Around the winter solstice, auroral light ripples above the ancient polar forest.',
  from:day(year,11,19),to:day(year,11,23),effect:'glow',need:3,
 });
 out.push({
  id:`newyear-${year}`,name:'New Year lights',
  desc:'The valley sky brightens with a quiet display as the year turns.',
  from:day(year,11,31),to:day(year+1,0,2),effect:'bursts',need:2,
 });
 for(const e of exams){
  if(new Date(e.at).getFullYear()!==year&&new Date(addDays(e.at,-14)).getFullYear()!==year)continue;
  out.push({
   id:`exam-${e.short}-${new Date(e.at).toISOString().slice(0,10)}`,name:`${e.short} exam run`,
   desc:`The two weeks before your ${e.short} exam. Keep your daily goal going to welcome a Therizinosaurus.`,
   from:addDays(midnight(e.at),-14),to:addDays(midnight(e.at),-1),effect:'exam',visitor:'therizinosaurus',need:7,
  });
 }
 return out;
}

export interface SeasonStatus { active:SeasonEvent[]; next?:SeasonEvent; progress:{ev:SeasonEvent;goalDays:number;earned:boolean}[] }
/** `graded` maps a local midnight to graded answers for that day. */
export function seasonStatus(now:number,graded:Map<number,number>,exams:{short:string;at:number}[]=[]):SeasonStatus {
 const y=new Date(now).getFullYear();
 const all=[...eventsFor(y-1,exams),...eventsFor(y,exams),...eventsFor(y+1,exams)]
  .filter((e,i,a)=>a.findIndex(x=>x.id===e.id)===i).sort((a,b)=>a.from-b.from);
 const today=midnight(now);
 const progress=all.filter(e=>e.from<=today).map(ev=>{
  let goalDays=0;for(let t=ev.from;t<=Math.min(ev.to,today);t=addDays(t,1))if((graded.get(t)??0)>=DAILY_GOAL)goalDays++;
  return{ev,goalDays,earned:goalDays>=ev.need};
 });
 return{active:all.filter(e=>e.from<=today&&today<=e.to),next:all.find(e=>e.from>today),progress};
}
export const daysUntil=(t:number,now:number)=>Math.round((midnight(t)-midnight(now))/DAY);
export {DAY};
