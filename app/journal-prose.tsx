import { Fragment } from "react";
import { proseStyle, type ProseBlock } from "./prose";

export function JournalProse({ block }: { block: ProseBlock }) {
  const { tag: Element, className, list } = proseStyle(block);
  const text = block.runs.map((run, i) => run.style === "strong" ? <strong key={i}>{run.text}</strong>
    : run.style === "em" ? <em key={i}>{run.text}</em> : <Fragment key={i}>{run.text}</Fragment>);
  if (Element === "hr") return <hr className={className}/>;
  if (list) return Element === "ol" ? <ol className={className} start={block.ordinal}><li>{text}</li></ol> : <ul className={className}><li>{text}</li></ul>;
  return <Element className={className}>{text}</Element>;
}
