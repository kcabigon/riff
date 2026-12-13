// integration: antenna

import { ExternalHyperlink, Paragraph, TextRun } from "docx";
import { readStoredStory } from "./story";

/**
 * A story in Word export (tiptap-to-docx): "Antenna: <link>", like the other
 * embeds. Written whether or not Antenna is turned off, so an export keeps
 * everything the piece holds.
 */
export function antennaDocxParagraphs(link: string | undefined): Paragraph[] {
  const url = readStoredStory(link)?.url;
  if (!url) return [];
  return [
    new Paragraph({
      children: [
        new TextRun({ text: "Antenna: " }),
        new ExternalHyperlink({
          link: url,
          children: [new TextRun({ text: url, style: "Hyperlink" })],
        }),
      ],
    }),
  ];
}
