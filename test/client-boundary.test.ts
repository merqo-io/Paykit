import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// React cannot serialise a function from a Server Component to a Client
// Component, so the page crashes at request time. jsdom renders never cross
// that boundary and the build does not render dynamic pages, so scan for it.
const ROOT = path.resolve(__dirname, "..");
const UI_DIST = path.join(ROOT, "node_modules/@merqo/ui/dist");
const UI_ENTRIES: Record<string, string> = {
  "@merqo/ui": "index.js",
  "@merqo/ui/primitives": "primitives.js",
};

function parse(file: string, text = readFileSync(file, "utf8")) {
  return ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
}

function isClientModule(source: ts.SourceFile): boolean {
  const first = source.statements[0];
  return (
    !!first &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use client"
  );
}

/** Names a `@merqo/ui` entry re-exports from a "use client" module. */
function clientExports(entry: string): Set<string> {
  const names = new Set<string>();
  for (const statement of parse(path.join(UI_DIST, entry)).statements) {
    if (!ts.isExportDeclaration(statement)) continue;
    const { exportClause, moduleSpecifier } = statement;
    if (!exportClause || !ts.isNamedExports(exportClause)) continue;
    if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) continue;
    const target = path.join(UI_DIST, moduleSpecifier.text);
    if (!isClientModule(parse(target))) continue;
    for (const element of exportClause.elements) names.add(element.name.text);
  }
  return names;
}

const CLIENT_EXPORTS = new Map(
  Object.entries(UI_ENTRIES).map(([name, file]) => [name, clientExports(file)]),
);

// Only literal containers are followed: a callback handed to `.map()` runs on
// the server and never crosses the boundary.
function holdsFunction(node: ts.Expression, functions: Set<string>): boolean {
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return true;
  if (ts.isIdentifier(node)) return functions.has(node.text);
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.some((el) => holdsFunction(el, functions));
  }
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.some(
      (prop) =>
        ts.isMethodDeclaration(prop) ||
        (ts.isPropertyAssignment(prop) &&
          holdsFunction(prop.initializer, functions)),
    );
  }
  return false;
}

/** `Component.prop` for every function a server module hands to a client one. */
function violations(source: ts.SourceFile): string[] {
  if (isClientModule(source)) return [];
  const clientTags = new Set<string>();
  const functions = new Set<string>();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      functions.add(statement.name.text);
    }
    if (!ts.isImportDeclaration(statement)) continue;
    const from = (statement.moduleSpecifier as ts.StringLiteral).text;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      const imported = (element.propertyName ?? element.name).text;
      if (CLIENT_EXPORTS.get(from)?.has(imported)) {
        clientTags.add(element.name.text);
      }
    }
  }

  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      clientTags.has(node.tagName.getText(source))
    ) {
      for (const attribute of node.attributes.properties) {
        if (!ts.isJsxAttribute(attribute)) continue;
        const { initializer } = attribute;
        if (!initializer || !ts.isJsxExpression(initializer)) continue;
        const name = attribute.name.getText(source);
        const value = initializer.expression;
        // A `*Component` prop is a component reference, which is a function.
        if (
          value &&
          (name.endsWith("Component") || holdsFunction(value, functions))
        ) {
          found.push(`${node.tagName.getText(source)}.${name}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("Server to Client Component boundary", () => {
  const check = (code: string) => violations(parse("fixture.tsx", code));
  const link = `import Link from "next/link";
    import { SegmentedControl } from "@merqo/ui";
    export const Tabs = () => <SegmentedControl LinkComponent={Link} />;`;

  it("flags a component prop unless the file is a Client Component", () => {
    expect(check(link)).toEqual(["SegmentedControl.LinkComponent"]);
    expect(check(`"use client";\n${link}`)).toEqual([]);
  });

  it("flags inline, declared and nested functions", () => {
    const code = `import { SegmentedControl as Tabs } from "@merqo/ui";
      function pick() {}
      export const A = () => <Tabs a={() => 1} b={pick} c={[{ d: () => 1 }]} />;`;
    expect(check(code)).toEqual(["Tabs.a", "Tabs.b", "Tabs.c"]);
  });

  it("allows data props and server-safe components", () => {
    const code = `import { DataTable, SegmentedControl } from "@merqo/ui";
      export const A = () => (
        <>
          <SegmentedControl options={[1].map((n) => ({ n }))} />
          <DataTable getRowKey={(row) => row.id} />
        </>
      );`;
    expect(check(code)).toEqual([]);
  });

  it("no source file passes a function into a client @merqo/ui component", () => {
    expect(existsSync(UI_DIST)).toBe(true);
    const offenders = readdirSync(path.join(ROOT, "src"), {
      recursive: true,
      encoding: "utf8",
    })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .flatMap((file) =>
        violations(parse(path.join(ROOT, "src", file))).map(
          (prop) => `src/${file.replaceAll("\\", "/")}: ${prop}`,
        ),
      );
    expect(offenders).toEqual([]);
  });
});
