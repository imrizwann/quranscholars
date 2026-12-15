import { Fragment } from "react";
import "./rich-text.css";

// Shows formatted text from parseRichText as ordinary React elements. Text is never
// treated as HTML, so markup typed by an instructor appears as text.
function Inline({ content }) {
  return content.map((item, index) => {
    if (item.type === "break") return <br key={index} />;
    let node = item.text;
    if (item.italic) node = <em>{node}</em>;
    if (item.bold) node = <strong>{node}</strong>;
    return <Fragment key={index}>{node}</Fragment>;
  });
}

export function RichTextBlocks({ blocks, headingLevel = 3 }) {
  const Heading = `h${Math.min(6, Math.max(2, headingLevel))}`;
  return blocks.map((block, index) => {
    if (block.type === "heading")
      return (
        <Heading key={index} dir="auto">
          <Inline content={block.content} />
        </Heading>
      );
    if (block.items) {
      const List = block.type === "orderedList" ? "ol" : "ul";
      return (
        <List key={index} dir="auto">
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex} dir="auto">
              <Inline content={item} />
            </li>
          ))}
        </List>
      );
    }
    return (
      <p key={index} dir="auto">
        <Inline content={block.content} />
      </p>
    );
  });
}

export default function RichText({ blocks, headingLevel, className, id }) {
  return (
    <div id={id} className={["rich-text", className].filter(Boolean).join(" ")}>
      <RichTextBlocks blocks={blocks} headingLevel={headingLevel} />
    </div>
  );
}
