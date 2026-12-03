export const observations = {
  people: "People",
  locations: "Locations",
  emotions: "Emotions",
  motifs: "Recurring motifs",
  recall: "Dream recall",
  control: "Dream control",
  awareness: "Lucid awareness",
} as const;

export type Observation = keyof typeof observations;
export type DreamDetails = {
  label?: string;
  time?: string;
  scenes?: { id: string; heading: string; body: string }[];
  observations?: Partial<Record<Observation, string>>;
  analysis?: string;
  reflection?: string;
};

export function hasDetails(details?: DreamDetails) {
  return !!details && (
    !!details.analysis?.trim() || !!details.reflection?.trim() ||
    !!details.scenes?.some(scene => scene.body.trim()) ||
    Object.values(details.observations ?? {}).some(text => text.trim())
  );
}
