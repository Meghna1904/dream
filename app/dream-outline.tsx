"use client";

import { observations, type DreamDetails, type Observation } from "./dream-details";
import { Icon } from "./ornaments";

export function DreamOutline({ details = {}, onChange, disabled }: {
  details?: DreamDetails;
  onChange: (details: DreamDetails) => void;
  disabled: boolean;
}) {
  const scenes = details.scenes ?? [];
  return <details className="dream-outline">
    <summary>Optional fields and headings</summary>
    <div className="outline-fields">
      <div className="outline-metadata">
        <label>Entry label<input maxLength={120} disabled={disabled} placeholder="Day or dream number" value={details.label ?? ""} onChange={event => onChange({ ...details, label: event.target.value })}/></label>
        <label>Time of day<input maxLength={120} disabled={disabled} placeholder="Morning" value={details.time ?? ""} onChange={event => onChange({ ...details, time: event.target.value })}/></label>
      </div>
      <fieldset>
        <legend>Scenes</legend>
        {scenes.map((scene, i) => <div className="outline-scene" key={scene.id}>
          <label>Scene {i + 1} heading<input maxLength={160} disabled={disabled} value={scene.heading} onChange={event => onChange({ ...details, scenes: scenes.map(item => item.id === scene.id ? { ...item, heading: event.target.value } : item) })}/></label>
          <label>Scene {i + 1} text<textarea rows={4} disabled={disabled} value={scene.body} onChange={event => onChange({ ...details, scenes: scenes.map(item => item.id === scene.id ? { ...item, body: event.target.value } : item) })}/></label>
          <button className="text-button" type="button" disabled={disabled} onClick={() => onChange({ ...details, scenes: scenes.filter(item => item.id !== scene.id) })}><Icon name="close" size={16}/> Remove scene</button>
        </div>)}
        <button className="button" type="button" disabled={disabled || scenes.length >= 30} onClick={() => onChange({ ...details, scenes: [...scenes, { id: crypto.randomUUID(), heading: "", body: "" }] })}>Add scene heading</button>
      </fieldset>
      <details className="outline-notes">
        <summary>Dream observations</summary>
        {(Object.entries(observations) as [Observation, string][]).map(([key, label]) => <label key={key}>{label}<input disabled={disabled} value={details.observations?.[key] ?? ""} onChange={event => onChange({ ...details, observations: { ...details.observations, [key]: event.target.value } })}/></label>)}
      </details>
      <label>Analysis<textarea rows={4} disabled={disabled} value={details.analysis ?? ""} onChange={event => onChange({ ...details, analysis: event.target.value })}/></label>
      <label>Reflection<textarea rows={4} disabled={disabled} value={details.reflection ?? ""} onChange={event => onChange({ ...details, reflection: event.target.value })}/></label>
    </div>
  </details>;
}
