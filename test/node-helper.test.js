'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const definition = require('../test-support/load-node-helper')();

const KEY = 'my-key';
const response = { data: { city: 'Kyiv', country: 'Ukraine', current: { pollution: { aqius: 42 } } } };

function makeHelper(t, config, fetchRemoteData) {
	global.config = { modules: [{ module: 'clock' }, { module: 'MMM-IQAir', config }] };
	t.after(() => delete global.config);
	return Object.assign(Object.create(definition), {
		fetchRemoteData,
		sent: [],
		sendSocketNotification(...args) { this.sent.push(args); },
	});
}

test('only the options from config.js are accepted', async t => {
	let calls = 0;
	const helper = makeHelper(t, { key: KEY }, async () => { calls++; return response; });
	const ask = payload => helper.socketNotificationReceived('IQAIR_GET_DATA', payload);

	await ask(null);
	await ask({ identifier: 'm1' });
	await ask({ identifier: 'm1', key: 'other' });
	await ask({ identifier: 'm1', key: KEY, lat: 1, lon: 2 });
	assert.equal(calls, 0);
	assert.ok(helper.sent.every(([name]) => name === 'IQAIR_ERROR'));

	helper.sent = [];
	await ask({ identifier: 'm1', key: KEY });
	assert.deepEqual(helper.sent, [['IQAIR_DATA', { identifier: 'm1', city: 'Kyiv', country: 'Ukraine', aqius: 42 }]]);
});

test('an empty key is never accepted', t => {
	assert.equal(makeHelper(t, { key: '' }).isConfigured({ key: '' }), false);
});

test('coordinates are sent only when set, 0 included', () => {
	assert.equal(definition.getUrl({ key: KEY }).search, '?key=my-key');
	assert.equal(definition.getUrl({ key: KEY, lat: 0, lon: 30.5 }).search, '?key=my-key&lat=0&lon=30.5');
	assert.equal(definition.getUrl({ key: 'a&lat=1' }).search, '?key=a%26lat%3D1');
});

test('a response without an index is an error', () => {
	assert.throws(() => definition.parseResponse({ status: 'fail' }), /no air quality index/);
});

test('HTTP errors, broken JSON and a silent server reject', async t => {
	const server = http.createServer((req, res) => {
		if (req.url === '/401') {
			res.writeHead(401).end();
		} else if (req.url === '/broken') {
			res.end('{');
		}
	});
	await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
	t.after(() => { server.closeAllConnections(); server.close(); });
	const get = (url, options, callback) => http.get(url, { timeout: 50 }, callback);
	const url = path => `http://127.0.0.1:${server.address().port}${path}`;

	await assert.rejects(definition.fetchRemoteData(url('/401'), get), /401 \(check key\)/);
	await assert.rejects(definition.fetchRemoteData(url('/broken'), get), SyntaxError);
	await assert.rejects(definition.fetchRemoteData(url('/silent'), get), /no answer in time/);
});
