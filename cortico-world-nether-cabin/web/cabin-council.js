import { HOUSE_STYLES } from './cabin-homestead-plan.js';

// Shared by the room, the two local World instances and the save validator.
// Never persist or pass the actual conversation as a plan.
export const PLACES = {
  pine: {label:'月夜松林',wood:'松木',stone:'青晶岩'},
  creek:{label:'竹溪浅滩',wood:'竹材',stone:'溪石'},
  maple:{label:'夕照枫谷',wood:'枫木',stone:'砂岩'},
};
export const PRIORITIES = {wood:'先采木料',stone:'先采石料',split:'分头采集'};
export function planOf(value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) return null;
  const {place,style,priority}=value;
  if (typeof place!=='string' || !Object.hasOwn(PLACES,place) ||
      typeof priority!=='string' || !Object.hasOwn(PRIORITIES,priority) ||
      !HOUSE_STYLES.some(s=>s.id===style)) return null;
  return {place,style,priority};
}
export function planLabel({place,style,priority}) {
  return [PLACES[place].label,PRIORITIES[priority],HOUSE_STYLES.find(s=>s.id===style).label].join(' · ');
}
