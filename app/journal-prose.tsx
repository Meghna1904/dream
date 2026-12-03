import { Fragment } from "react";

function inline(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export function JournalProse({ text }: { text: string }) {
  const blocks = text.trim().replace(/\r\n/g, "\n").split(/\n+/);
  const parts = [];
  for (let i = 0; i < blocks.length; i++) {
    const line = blocks[i].trim();
    if (!line) continue;
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      parts.push(heading[1].length <= 2 ? <h3 key={i}>{inline(heading[2])}</h3> : <h4 key={i}>{inline(heading[2])}</h4>);
    } else if (/^---+$/.test(line)) {
      parts.push(<hr key={i}/>);
    } else if (/^(?:[-*]|\d+\.)\s+/.test(line)) {
      const first = i;
      const ordered = /^\d+\./.test(line);
      const bullet = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
      const items = [];
      while (i < blocks.length && bullet.test(blocks[i].trim())) {
        items.push(<li key={i}>{inline(blocks[i].trim().replace(bullet, ""))}</li>);
        i++;
      }
      i--;
      parts.push(ordered ? <ol key={first}>{items}</ol> : <ul key={first}>{items}</ul>);
    } else {
      parts.push(<p key={i}>{inline(line)}</p>);
    }
  }
  return <div className="entry-prose journal-prose">{parts}</div>;
}
