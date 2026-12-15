import { describe, expect, it } from "vitest";
import { parseUsers } from "./startup";

describe("parseUsers", () => {
  it("leest accounts en slaat onvolledige over", () => {
    expect(parseUsers(" Michiel@X.nl | Michiel | md ; kapot|Jan ; jan@y.nl|Jan|JP")).toEqual([
      { email: "michiel@x.nl", name: "Michiel", initials: "MD" },
      { email: "jan@y.nl", name: "Jan", initials: "JP" },
    ]);
    expect(parseUsers(undefined)).toEqual([]);
  });
});
