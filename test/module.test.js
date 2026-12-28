'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const definition = require('../test-support/load-module')();

function makeInstance(config = {}) {
	return Object.assign(Object.create(definition), {
		identifier: 'module_1',
		config: { ...definition.defaults, key: 'my-key', ...config },
		sent: [],
		scheduled: [],
		updateDom() {},
		sendSocketNotification(...args) { this.sent.push(args); },
		scheduleRequest(minutes) { this.scheduled.push(minutes); },
	});
}

test('every index has a status, also above 500', () => {
	const colors = [0, 50, 51, 100, 101, 150, 151, 200, 201, 300, 301, 500, 501, 999]
		.map(aqi => definition.getCurrentStatus(aqi).imgColor);
	assert.deepEqual(colors, ['green', 'green', 'yellow', 'yellow', 'orange', 'orange', 'red', 'red',
		'purple', 'purple', 'maroon', 'maroon', 'maroon', 'maroon']);
});

test('updateTime has a minimum and a fallback', () => {
	assert.deepEqual([undefined, 'x', 0, 1, 5, 45].map(updateTime => makeInstance({ updateTime }).getUpdateTime()),
		[30, 30, 30, 5, 5, 45]);
});

test('without a key nothing is requested', () => {
	const instance = makeInstance({ key: '' });
	instance.start();
	assert.deepEqual([instance.sent, instance.scheduled], [[], []]);
});

test('a failure keeps the last data and is retried sooner', () => {
	const instance = makeInstance();
	instance.start();
	instance.socketNotificationReceived('IQAIR_DATA', { identifier: 'module_1', city: 'Kyiv', country: 'Ukraine', aqius: 42 });
	instance.socketNotificationReceived('IQAIR_ERROR', { identifier: 'module_1' });
	assert.equal(instance.airData.aqius, 42);
	assert.deepEqual(instance.scheduled, [30, 5]);
	assert.equal(instance.isStale(instance.updatedAt + 89 * 60000), false);
	assert.equal(instance.isStale(instance.updatedAt + 91 * 60000), true);
});

test('answers for another instance are ignored', () => {
	const instance = makeInstance();
	instance.socketNotificationReceived('IQAIR_DATA', { identifier: 'module_2', aqius: 42 });
	assert.equal(instance.airData, null);
});
