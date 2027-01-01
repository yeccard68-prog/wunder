// The credit under the picture of a question often names the answer (file "Flag_of_Gabon.svg", a painter, a country):
// it may only appear once the question is answered (docs/BACKEND.md section 169).  Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import KnowledgeCard from "../components/KnowledgeCard";
import { Ctx } from "../lib/store";
import type { AnswerRecord, Item } from "../lib/types";

const flag = {
  id: "wd-flag-Q1000", kind: "question", categoryId: "earth", difficulty: 2, createdAt: "2026-10-01T00:00:00Z", popularity: 0,
  question: "Zu welchem Land gehört diese Flagge?", options: ["Ghana", "Gabun", "Togo", "Kamerun"],
  source: { name: "Wikidata", url: "https://www.wikidata.org/wiki/Q1000" },
  imageUrl: "/img/gen/wd-flag-Q1000.webp", imageCredit: "Flag of Gabon · Public domain", imageSource: "https://commons.wikimedia.org/wiki/File:Flag_of_Gabon.svg",
} as unknown as Item;
const known: AnswerRecord = { correct: true, at: "2026-12-01T10:00:00Z", categoryId: "earth", difficulty: 2, box: null, due: null, reviews: 0, correctIndex: 1, explanation: "Die Flagge von Gabun." };

/** The card as HTML, for a user with these earlier answers. */
const card = (answers: Record<string, AnswerRecord>, locale = "de") => {
  const store = { state: { settings: { locale }, ageBand: null, answers, likes: [], saves: [] } };
  return renderToStaticMarkup(createElement(Ctx.Provider, { value: store as never }, createElement(KnowledgeCard, { item: flag })));
};
const GIVES_AWAY = /Flag.of.Gabon|commons\.wikimedia|wikidata\.org/;

test("before the answer the card shows the picture, but neither its credit nor a link that names the answer", () => {
  const html = card({});
  assert.match(html, /wd-flag-Q1000\.webp/);
  assert.doesNotMatch(html, GIVES_AWAY);
  assert.match(html, /Bildnachweis nach der Antwort/); // says where the credit is
  assert.match(card({}, "en"), /Picture credit after your answer/);
});

test("once answered, author, licence and the link to the original file are there", () => {
  const html = card({ [flag.id]: known });
  assert.match(html, /href="https:\/\/commons\.wikimedia\.org\/wiki\/File:Flag_of_Gabon\.svg"[^>]*>Flag of Gabon · Public domain</);
  assert.doesNotMatch(html, /Bildnachweis nach der Antwort/);
});

test("a question that is due for repetition asks again – and hides the credit again", () => {
  const html = card({ [flag.id]: { ...known, correct: false, box: 0, due: "2026-12-02T10:00:00Z" } });
  assert.doesNotMatch(html, GIVES_AWAY);
});
