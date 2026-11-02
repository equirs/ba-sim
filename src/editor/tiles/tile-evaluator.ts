import type * as TS from "typescript";
import type { Tile } from "../../sim/tile";

// the worker passes in Monaco's bundled TypeScript, tests the npm package
type Ts = typeof TS;
type Value = number | Tile | readonly (Value | undefined)[];

// deep enough for chains of constants, and stops a constant that refers to itself
const MAX_DEPTH = 64;
const TILE_FILE = /\/node_modules\/ba-sim\/core\/tile\.ts$/;

/**
 * Returns the tile of the innermost expression at the offset, or null if none has a tile that follows from constants
 * (e.g. a function parameter or `d.me.position`).
 */
export function tileAt(ts: Ts, program: TS.Program, fileName: string, offset: number): Tile | null {
  const file = program.getSourceFile(fileName);
  if (file === undefined) {
    return null;
  }
  const evaluator = new Evaluator(ts, program.getTypeChecker());
  for (let node = innermostNode(ts, file, offset); node !== undefined; node = node.parent) {
    // tokens include operators (e.g. the `+` in `a.x + 1`)
    if (!ts.isToken(node) && !ts.isExpression(node) && !ts.isPropertyAssignment(node)) {
      return null;
    }
    const value = evaluator.evaluate(node, 0);
    if (isTile(value)) {
      return value;
    }
  }
  return null;
}

function innermostNode(ts: Ts, file: TS.SourceFile, offset: number): TS.Node | undefined {
  let found: TS.Node | undefined;
  const visit = (node: TS.Node): void => {
    if (node.getStart(file) <= offset && offset < node.getEnd()) {
      found = node;
      ts.forEachChild(node, visit);
    }
  };
  ts.forEachChild(file, visit);
  return found;
}

function isTile(value: Value | undefined): value is Tile {
  return typeof value === "object" && !Array.isArray(value);
}

/** Works out numbers, tiles and arrays of them from literals, arithmetic, `tile(x, y)` and `const` declarations. */
class Evaluator {
  constructor(
    private readonly ts: Ts,
    private readonly checker: TS.TypeChecker,
  ) {}

  evaluate(node: TS.Node, depth: number): Value | undefined {
    const ts = this.ts;
    const inner = this.unwrap(node);
    const next = depth + 1;
    if (depth > MAX_DEPTH) {
      return undefined;
    } else if (ts.isNumericLiteral(inner)) {
      return Number(inner.text);
    } else if (ts.isPrefixUnaryExpression(inner)) {
      return this.negation(inner, next);
    } else if (ts.isBinaryExpression(inner)) {
      return this.arithmetic(inner, next);
    } else if (ts.isPropertyAccessExpression(inner)) {
      return this.coordinate(inner, next);
    } else if (ts.isElementAccessExpression(inner)) {
      return this.element(inner, next);
    } else if (ts.isArrayLiteralExpression(inner)) {
      return inner.elements.map((element) => this.evaluate(element, next));
    } else if (ts.isObjectLiteralExpression(inner)) {
      return this.objectTile(inner, next);
    } else if (ts.isCallExpression(inner)) {
      return this.tileCall(inner, next);
    }
    return ts.isIdentifier(inner) ? this.constant(this.checker.getSymbolAtLocation(inner), next) : undefined;
  }

  // skips parentheses and type-only wrappers (e.g. `as const`)
  private unwrap(node: TS.Node): TS.Node {
    const ts = this.ts;
    let inner = node;
    while (
      ts.isParenthesizedExpression(inner) ||
      ts.isAsExpression(inner) ||
      ts.isSatisfiesExpression(inner) ||
      ts.isNonNullExpression(inner)
    ) {
      inner = inner.expression;
    }
    return inner;
  }

  private negation(node: TS.PrefixUnaryExpression, depth: number): Value | undefined {
    const operand = this.evaluate(node.operand, depth);
    if (typeof operand !== "number") {
      return undefined;
    }
    const { MinusToken, PlusToken } = this.ts.SyntaxKind;
    return node.operator === MinusToken ? -operand : node.operator === PlusToken ? operand : undefined;
  }

  private arithmetic(node: TS.BinaryExpression, depth: number): Value | undefined {
    const left = this.evaluate(node.left, depth);
    const right = this.evaluate(node.right, depth);
    if (typeof left !== "number" || typeof right !== "number") {
      return undefined;
    }
    const { PlusToken, MinusToken, AsteriskToken } = this.ts.SyntaxKind;
    switch (node.operatorToken.kind) {
      case PlusToken:
        return left + right;
      case MinusToken:
        return left - right;
      case AsteriskToken:
        return left * right;
      default:
        return undefined;
    }
  }

  private coordinate(node: TS.PropertyAccessExpression, depth: number): Value | undefined {
    const name = node.name.text;
    const owner = name === "x" || name === "y" ? this.evaluate(node.expression, depth) : undefined;
    return isTile(owner) ? owner[name as "x" | "y"] : undefined;
  }

  private element(node: TS.ElementAccessExpression, depth: number): Value | undefined {
    const array = this.evaluate(node.expression, depth);
    const index = this.evaluate(node.argumentExpression, depth);
    return Array.isArray(array) && typeof index === "number" ? (array as Value[])[index] : undefined;
  }

  private objectTile(node: TS.ObjectLiteralExpression, depth: number): Value | undefined {
    const coordinates = new Map<string, Value | undefined>();
    for (const property of node.properties) {
      if (this.ts.isPropertyAssignment(property) && this.ts.isIdentifier(property.name)) {
        coordinates.set(property.name.text, this.evaluate(property.initializer, depth));
      } else if (this.ts.isShorthandPropertyAssignment(property)) {
        const symbol = this.checker.getShorthandAssignmentValueSymbol(property);
        coordinates.set(property.name.text, this.constant(symbol, depth));
      }
    }
    return toTile(coordinates.get("x"), coordinates.get("y"));
  }

  private tileCall(node: TS.CallExpression, depth: number): Value | undefined {
    if (node.arguments.length !== 2 || !this.isTileFunction(node.expression)) {
      return undefined;
    }
    const [x, y] = node.arguments.map((argument) => this.evaluate(argument, depth));
    return toTile(x, y);
  }

  private isTileFunction(callee: TS.Expression): boolean {
    const declaration = this.declaration(this.checker.getSymbolAtLocation(callee));
    return (
      declaration !== undefined &&
      this.ts.isFunctionDeclaration(declaration) &&
      declaration.name?.text === "tile" &&
      TILE_FILE.test(declaration.getSourceFile().fileName)
    );
  }

  private constant(symbol: TS.Symbol | undefined, depth: number): Value | undefined {
    const declaration = this.declaration(symbol);
    const ts = this.ts;
    if (
      declaration === undefined ||
      !ts.isVariableDeclaration(declaration) ||
      (ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) === 0 ||
      declaration.initializer === undefined
    ) {
      return undefined;
    }
    return this.evaluate(declaration.initializer, depth);
  }

  // follows imports and re-exports to the declaration
  private declaration(symbol: TS.Symbol | undefined): TS.Declaration | undefined {
    if (symbol === undefined) {
      return undefined;
    }
    const target = symbol.flags & this.ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(symbol) : symbol;
    return target.valueDeclaration;
  }
}

function toTile(x: Value | undefined, y: Value | undefined): Tile | undefined {
  return typeof x === "number" && typeof y === "number" ? { x, y } : undefined;
}
