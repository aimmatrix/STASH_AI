// Jest stand-in for babel-rewritten lucide deep imports
// (lucide-react-native/dist/esm/icons/<name>). Those files export ONLY a
// default component, so the mock must too — mapping them back to the package
// index (named exports) hands React a module object as an element type.
const React = require('react');

const LucideIconMock = (props) => React.createElement('LucideIcon', props);

module.exports = LucideIconMock;
module.exports.default = LucideIconMock;
module.exports.__esModule = true;
