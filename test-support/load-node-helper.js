'use strict';

const Module = require('module');

// Requires the real node_helper.js with MagicMirror's modules stubbed and
// returns its definition object.
module.exports = function loadNodeHelper() {
	const originalLoad = Module._load;
	Module._load = function(request, ...rest) {
		if (request === 'node_helper') {
			return { create: definition => definition };
		}
		if (request === 'logger') {
			return { info() {}, warn() {}, error() {}, log() {} };
		}
		return originalLoad.call(this, request, ...rest);
	};
	try {
		return require('../node_helper.js');
	} finally {
		Module._load = originalLoad;
	}
};
