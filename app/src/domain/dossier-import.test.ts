import { describe, expect, it } from "vitest";
import { entryOf, guessArticle, guessType, IGNORED, proposalProblem, proposeDossier } from "./dossier-import";

const types = [
  { key: "ppwr_doc", name: "PPWR declaration of conformity", scope: "article" as const },
  { key: "food_grade_doc", name: "Food grade declaration (DoC)", scope: "article" as const },
  { key: "design_drawing", name: "Design drawing", scope: "article" as const },
  { key: "code_of_conduct", name: "Supplier code of conduct", scope: "supplier" as const },
  { key: "own_haccp", name: "HACCP-plan leverancier", scope: "supplier" as const },
];

describe("reading a dossier", () => {
  it("finds the type from the folders, then the file name, then the type's own name", () => {
    expect(guessType(entryOf(0, "Dossier/184 Folie/Conformiteitverklaring/abc.pdf", 1), types)).toBe(
      "ppwr_doc",
    );
    expect(guessType(entryOf(0, "DoC/184 C300203.pdf", 1), types)).toBe("food_grade_doc");
    expect(guessType(entryOf(0, "Gedragscode getekend.pdf", 1), types)).toBe("code_of_conduct");
    expect(guessType(entryOf(0, "haccp-plan leverancier 2026.pdf", 1), types)).toBe("own_haccp");
    expect(guessType(entryOf(0, "scan001.pdf", 1), types)).toBeNull();
  });

  it("finds the article number at the start of a file or folder name", () => {
    expect(guessArticle(entryOf(0, "Ontwerptekening/184 C300203.pdf", 1))).toEqual({
      number: "184",
      label: "C300203",
    });
    expect(guessArticle(entryOf(0, "184 Folie/tekening.pdf", 1))).toEqual({ number: "184", label: "Folie" });
    expect(guessArticle(entryOf(0, "tekening.pdf", 1))).toBeNull();
  });

  it("proposes an article, a new number or a conflict, and skips system files", () => {
    const own = [{ id: "a1", article_number: "184" }];
    const [a, b, c, d] = proposeDossier(
      [
        entryOf(0, "184/DoC/x.pdf", 1),
        entryOf(1, "200 Bakje/DoC/y.pdf", 1),
        entryOf(2, "300/DoC/z.pdf", 1),
        entryOf(3, "Gedragscode.pdf", 1),
      ],
      types,
      own,
      new Set(["300"]),
    );
    expect(a).toMatchObject({ typeKey: "food_grade_doc", articleId: "a1" });
    expect(b).toMatchObject({ articleId: null, newNumber: "200", suggestedName: "Bakje" });
    expect(c).toMatchObject({ conflict: "300", newNumber: null });
    expect(d).toMatchObject({ typeKey: "code_of_conduct", articleId: null });
    expect(proposalProblem(b, types, true)).toBeNull();
    expect(proposalProblem(b, types, false)).toBe("Choose the article");
    expect(proposalProblem(c, types, true)).toBe("This article number belongs to another supplier");
    expect(IGNORED.test("__MACOSX/._x.pdf")).toBe(true);
    expect(IGNORED.test("map/~$doc.docx")).toBe(true);
  });
});

describe("known article numbers", () => {
  it("also finds numbers with letters, the longest first", () => {
    const own = [
      { id: "a", article_number: "V-100" },
      { id: "b", article_number: "V-1000" },
    ];
    const [x, y] = proposeDossier(
      [entryOf(0, "Dossier/V-100 Bakje/DoC/v.pdf", 1), entryOf(1, "PPWR/v-1000_ppwr.pdf", 1)],
      types,
      own,
      new Set(),
    );
    expect(x.articleId).toBe("a");
    expect(y).toMatchObject({ articleId: "b", typeKey: "ppwr_doc" });
  });
});
