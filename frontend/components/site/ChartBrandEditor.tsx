"use client";

import Image from "next/image";
import { createContext, useContext, useState, type ReactNode } from "react";
import { acceptLogo, resolveStyle, themeSchema, type Scope, type Theme } from "@lib/brandThemes";
import { chartSvg, type Chart } from "@lib/chartStudio";
import { initialQuery } from "@lib/workspaceQuery";
import { Button } from "@components/ui/button";

const Access = createContext<Scope | null>(null);

export function ThemeScope({scope, children}: {scope: Scope | null; children: ReactNode}) {
  return <Access.Provider value={scope}>{children}</Access.Provider>;
}

function sample(shots: boolean): Chart {
  const pairs = shots
    ? [[-22,4],[-21.9,4],[0,1],[0,1],[0,3],[5,7],[13,18],[0,23],[21,7]]
    : [[1,19],[2,26],[3,21],[4,25],[5,24],[6,31]];
  return {
    query: initialQuery("nba", shots ? "synthetic_shots" : "synthetic_scoring"),
    mode: shots ? "scatter" : "trend",
    x: shots ? "Horizontal position" : "Game", y: shots ? "Court depth" : "Points",
    xUnit: shots ? "ft" : "", yUnit: shots ? "ft" : "",
    points: pairs.map(([x,y]) => ({x,y,season:null})),
  };
}

const field = "min-w-0 max-w-full rounded-md border bg-background px-2 py-1";
function Editor({scope, chart}: {scope: Scope; chart: Chart}) {
  const [theme, set] = useState<Theme>({
    brand:"sdv", font:"sans-serif", attribution:"Research desk", showLogo:false,
  });
  const [slot, choose] = useState("1");
  const [message, report] = useState("");
  const [busy, pending] = useState(false);
  const style = resolveStyle(scope, theme)!;

  async function persist(action: "save" | "open") {
    pending(true);
    const key = scope.key + "-" + slot;
    try {
      const token = sessionStorage.getItem(key);
      if (action === "open" && !token) return report("This slot is empty.");
      const r = await fetch("/api/account/chart/themes", {
        method:"POST", headers:{"Content-Type":"application/json","X-Theme":scope.key},
        body:JSON.stringify(action === "save" ? { action, theme } : { action, token }),
      });
      if (!r.ok) return report("Check your theme and account access. Reload if approval changed.");
      const data = await r.json();
      if (action === "save") {
        if (typeof data.token !== "string") throw Error();
        sessionStorage.setItem(key,data.token);
      } else {
        const next = themeSchema.parse(data);
        if (!resolveStyle(scope,next)) throw Error();
        set(next);
      }
      report(action === "save" ? "Theme saved to slot " + slot : "Theme loaded.");
    } catch { report("Could not access this private theme."); }
    finally { pending(false); }
  }

  async function selectLogo(file: File) {
    const refuse = () => report("Select an exact copy of the approved PNG. Your theme is unchanged.");
    if (file.type !== "image/png" || file.size > 16500) return refuse();
    pending(true);
    try {
      const raw = new Uint8Array(await file.arrayBuffer());
      const next = acceptLogo(theme, style.brand, "data:image/png;base64," + btoa(String.fromCharCode(...raw)));
      if (theme === next) return refuse();
      set(next);
      report("Approved logo selected.");
    } catch { refuse(); }
    finally { pending(false); }
  }

  return <fieldset disabled={busy} className="min-w-0 space-y-4 py-3 text-sm">
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1">Approved palette
        <select className={field} value={theme.brand} onChange={e=>set({...theme,brand:e.target.value,showLogo:false})}>
          {scope.brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Typography
        <select className={field} value={theme.font} onChange={e=>set({...theme,font:themeSchema.shape.font.parse(e.target.value)})}>
          <option value="sans-serif">Sans serif</option><option value="serif">Serif</option><option value="monospace">Monospace</option>
        </select>
      </label>
      <label className="grid gap-1">Attribution
        <input className={field} maxLength={48} value={theme.attribution} onChange={e=>set({...theme,attribution:e.target.value})}/>
      </label>
    </div>
    {style.brand.logo && <div className="flex flex-wrap items-center gap-3">
      <label><input type="checkbox" checked={theme.showLogo} onChange={e=>set({...theme,showLogo:e.target.checked})}/> Use approved logo</label>
      <label>Verify your copy locally <input className="max-w-full" type="file" accept="image/png" onChange={e=>{
        const file=e.target.files?.[0]; e.target.value=""; if (file) void selectLogo(file);
      }}/></label>
    </div>}
    <div className="grid gap-3 lg:grid-cols-2">
      {[chart,sample(false),sample(true)].map((item,i)=>{
        const label=["Current query","Example scoring trend","Example shot density · darker squares show more attempts"][i];
        return <figure key={i} className={i===0 ? "lg:col-span-2" : ""}>
          <figcaption className="mb-1 font-medium">{label}</figcaption>
          <Image unoptimized src={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(chartSvg(item,{...style,shots:i===2}))}
            alt={label + " · " + style.brand.name} width={900} height={550} className="h-auto w-full rounded-md border"/>
        </figure>;
      })}
    </div>
    <p>Private previews last up to 24 hours in this tab. Saving replaces the selected slot. Chart exports keep the standard styling.</p>
    <div className="flex flex-wrap items-center gap-3">
      <select aria-label="Private theme slot" className={field} value={slot} onChange={e=>{choose(e.target.value);report("");}}>
        {["1","2","3"].map(n=><option key={n} value={n}>Theme {n}</option>)}
      </select>
      <Button type="button" variant="outline" onClick={()=>persist("open")}>Load</Button>
      <Button type="button" disabled={!themeSchema.safeParse(theme).success} onClick={()=>persist("save")}>Save theme</Button>
    </div>
    <p role="status">{message}</p>
  </fieldset>;
}

export default function ChartBrandEditor({chart}: {chart: Chart}) {
  const scope=useContext(Access);
  const [open,setOpen]=useState(false);
  return scope && <details className="rounded-lg border p-3" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Private chart themes</summary>
    {open && <Editor scope={scope} chart={chart}/>}
  </details>;
}
