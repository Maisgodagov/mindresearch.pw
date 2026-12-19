import { describe, expect, it } from "vitest";
import { calculate, definition, initialCatalog, validateAnswers } from "./model.js";
import { scoreIpipNeo120 } from "../scoring/ipipNeo120.js";
import { publicDocument } from "./render.js";
import { methodsSitemap } from "./static-pages.js";
import { memoryRepository } from "./testing.js";

// Independent item positions and inverse keys from Johnson's four-item scale table.
const cases = [
  {slug:"ipip-friendliness",key:"E1",items:[2,32,62,92],reverse:[2,3],mixed:2},
  {slug:"ipip-gregariousness",key:"E2",items:[7,37,67,97],reverse:[2,3],mixed:2},
  {slug:"ipip-altruism",key:"A3",items:[14,44,74,104],reverse:[2,3],mixed:2},
  {slug:"ipip-sympathy",key:"A6",items:[29,59,89,119],reverse:[2,3],mixed:2},
  {slug:"ipip-cautiousness",key:"C6",items:[30,60,90,120],reverse:[0,1,2,3],mixed:3.5},
] as const;
describe("five additional four-item public scales", () => {
  it.each(cases)("preserves source wording, scoring and privacy metadata for $slug", ({slug,key,items,reverse,mixed}) => {
    const method = initialCatalog.find(m=>m.slug===slug)!;
    const def = definition(method);
    expect(def.questions.map(q=>Number(q.code.split("_").at(-1)))).toEqual(items);
    expect(def.questions).toHaveLength(4);
    expect(method.audience).toContain("по-английски");
    const run = (values:number[]) => calculate(def,Object.fromEntries(def.questions.map((q,i)=>[q.code,values[i]])));
    expect(run([1,2,3,4]).scales[0].value).toBe(mixed);
    expect(run([3,3,3,3]).scales[0].value).toBe(3);
    expect(run(items.map((_,i)=>(reverse as readonly number[]).includes(i)?1:5)).scales[0].value).toBe(5);
    expect(run(items.map((_,i)=>(reverse as readonly number[]).includes(i)?5:1)).scales[0].value).toBe(1);
    // Every possible answer pattern agrees with the independently specified key and full battery.
    for(let pattern=0;pattern<625;pattern++) {
      let value=pattern; const values=items.map(()=>{const answer=value%5+1;value=Math.floor(value/5);return answer;});
      const expected=values.reduce((sum,v,i)=>sum+((reverse as readonly number[]).includes(i)?6-v:v),0)/4;
      const result=run(values);
      expect(result.scales[0].value).toBe(expected);
      const complete=new Map(Array.from({length:120},(_,i)=>[i+1,3]));
      items.forEach((item,i)=>complete.set(item,values[i]));
      expect(scoreIpipNeo120(complete)!.facets[key].average).toBe(expected);
      expect(result.scales[0]).toMatchObject({min:1,max:5});
      expect(result.scales[0].cardExplanation).toBeTruthy();
    }
    expect(()=>validateAnswers(def,{},true)).toThrow();
    expect(()=>validateAnswers(def,{[def.questions[0].code]:6})).toThrow();
    expect(()=>definition({...method,version:method.version+"-changed"})).toThrow();
    const html=publicDocument(initialCatalog,method);
    expect(html.head).toContain(`https://mindresearch.pro/methods/${slug}/`);
    expect(html.head).toContain(`images/tests/${slug}.png`);
    expect(html.body).toContain(method.sources[0].url);
    expect(html.body).toContain("Джонсона (2014)");
  });
  it("includes exactly five new publications in the generated sitemap", async()=>{
    const publications=await memoryRepository().publications();
    const xml=methodsSitemap(publications);
    for(const {slug} of cases)expect(xml).toContain(`<loc>https://mindresearch.pro/methods/${slug}/</loc>`);
    expect(xml).not.toContain("/assessment/");
  });
});
