'use strict';

// Stubs the globals MagicMirror provides, requires the real module source and
// returns the definition it registers.
module.exports = function loadModule() {
	let definition = null;
	global.Module = { register(name, def) { definition = def; } };
	global.Log = { info() {}, error() {}, log() {} };
	const file = require.resolve('../MMM-IQAir.js');
	delete require.cache[file];
	require(file);
	delete global.Module;
	return definition;
};
