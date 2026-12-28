/* Magic Mirror
 * Node Helper: MMM-IQAir
 *
 * By PavlenkoM
 */

const NodeHelper = require("node_helper");
const Log = require("logger");
const https = require("https");

const MODULE_NAME = "MMM-IQAir";
const API_URL = "https://api.airvisual.com/v2/nearest_city";
const TIMEOUT = 20 * 1000;

module.exports = NodeHelper.create({
	socketNotificationReceived: async function(notification, payload) {
		if (notification !== 'IQAIR_GET_DATA') {
			return;
		}
		const { identifier } = payload || {};
		try {
			if (!this.isConfigured(payload)) {
				throw new Error('these options are not in config.js');
			}
			const response = await this.fetchRemoteData(this.getUrl(payload));
			this.sendSocketNotification('IQAIR_DATA', { identifier, ...this.parseResponse(response) });
		} catch (e) {
			Log.error(`${MODULE_NAME}: could not get the air quality: ${e.message}`);
			this.sendSocketNotification('IQAIR_ERROR', { identifier });
		}
	},

	// The options come from the browser, so only accept those of a module in
	// config.js: otherwise any page client could send requests through the mirror.
	isConfigured: function(payload) {
		return (global.config?.modules || []).some(({ module, config }) => (
			module === MODULE_NAME
			&& Boolean(config?.key)
			&& payload?.key === config.key
			&& payload.lat === config.coordinates?.lat
			&& payload.lon === config.coordinates?.lon
		));
	},

	// Without coordinates the API finds the city by IP.
	getUrl: function({ key, lat, lon }) {
		const url = new URL(API_URL);
		url.searchParams.set('key', key);
		if (lat !== undefined && lon !== undefined) {
			url.searchParams.set('lat', lat);
			url.searchParams.set('lon', lon);
		}
		return url;
	},

	parseResponse: function(response) {
		const { city, country, current } = response?.data || {};
		const aqius = current?.pollution?.aqius;
		if (typeof aqius !== 'number') {
			throw new Error('the response has no air quality index');
		}
		return { city, country, aqius };
	},

	fetchRemoteData: function(url, get = https.get) {
		return new Promise((resolve, reject) => {
			const request = get(url, { timeout: TIMEOUT }, response => {
				const { statusCode } = response;
				if (statusCode !== 200) {
					response.resume();
					const hint = [401, 403].includes(statusCode) ? ' (check key)' : '';
					reject(new Error(`Status Code: ${statusCode}${hint}`));
					return;
				}

				response.setEncoding('utf8');
				let rawData = '';
				response.on('data', chunk => { rawData += chunk; });
				response.on('error', reject);
				response.on('end', () => {
					try {
						resolve(JSON.parse(rawData));
					} catch (e) {
						reject(e);
					}
				});
			});
			request.on('timeout', () => request.destroy(new Error('no answer in time')));
			request.on('error', reject);
		});
	},
});
