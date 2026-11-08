/**
 * Flags generator calls whose steps never run, e.g. `m.stall("shrink")` or `yield m.wait()` where `yield*` belongs. Needs
 * type info.
 */
export default {
  meta: {
    type: "problem",
    docs: { description: "Require yield* before calls that return generators, such as script steps" },
    hasSuggestions: true,
    messages: {
      unrun: "{{name}} returns steps that never run without yield*",
      yieldStar: "yield passes {{name}}'s steps on without running them. Use yield*",
      addYieldStar: "Add yield*",
    },
    schema: [],
  },
  create(context) {
    const services = context.sourceCode.parserServices;
    const isGenerator = (node) => services.getTypeAtLocation(node).getSymbol()?.getName() === "Generator";
    const nameOf = (call) => `${context.sourceCode.getText(call.callee)}()`;
    return {
      "ExpressionStatement > CallExpression"(node) {
        if (!isGenerator(node)) {
          return;
        }
        const suggest = inGenerator(node)
          ? [{ messageId: "addYieldStar", fix: (f) => f.insertTextBefore(node, "yield* ") }]
          : [];
        context.report({ node, messageId: "unrun", data: { name: nameOf(node) }, suggest });
      },
      "YieldExpression[delegate=false]"(node) {
        if (node.argument?.type !== "CallExpression" || !isGenerator(node.argument)) {
          return;
        }
        const fix = (f) => f.replaceTextRange([node.range[0], node.argument.range[0]], "yield* ");
        const data = { name: nameOf(node.argument) };
        context.report({ node, messageId: "yieldStar", data, suggest: [{ messageId: "addYieldStar", fix }] });
      },
    };
  },
};

function inGenerator(node) {
  for (let at = node.parent; at !== null && at !== undefined; at = at.parent) {
    if (
      at.type === "FunctionDeclaration" ||
      at.type === "FunctionExpression" ||
      at.type === "ArrowFunctionExpression"
    ) {
      return at.generator === true;
    }
  }
  return false;
}
