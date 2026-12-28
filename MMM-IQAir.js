const AIR_QUALITY_MODULE_NAME = "MMM-IQAir";

// Minutes. Every request counts towards the limits of the API key. A failed
// request is also repeated after this time, not after the whole updateTime.
const AIR_QUALITY_MIN_UPDATE_TIME = 5;

// Minutes an update may be overdue before the module is dimmed.
const AIR_QUALITY_STALE_AFTER = 60;

Module.register(AIR_QUALITY_MODULE_NAME, {
    requiresVersion: "2.20.0",

    defaults: {
        key: '',
        updateTime: 30, // in minutes, 5 at least
        isColored: false,
        coordinates: null, // { lat, lon }; null: detected by IP
    },

    iconSvg: '',

    modName: AIR_QUALITY_MODULE_NAME,

    qualityList: {
        good: {
            endPoints: 50,
            bgColor: '#a8e05f',
            imgColor: 'green',
            titleColor: '#607631',
            title: 'Good',
        },
        moderate: {
            endPoints: 100,
            bgColor: '#fdd64b',
            imgColor: 'yellow',
            titleColor: '#8C6C1D',
            title: 'Moderate'
        },
        unhealthySensitive: {
            endPoints: 150,
            bgColor: '#ff9b57',
            imgColor: 'orange',
            titleColor: '#974A20',
            title: 'Unhealthy for sensitive groups'
        },
        unhealthy: {
            endPoints: 200,
            bgColor: '#fe6a69',
            imgColor: 'red',
            titleColor: '#942431',
            title: 'Unhealthy'
        },
        veryUnhealthy: {
            endPoints: 300,
            bgColor: '#a070b6',
            imgColor: 'purple',
            titleColor: '#543B63',
            title: 'Very Unhealthy'
        },
        hazardous: {
            endPoints: Infinity, // the index can exceed 500
            bgColor: '#a06a7b',
            imgColor: 'maroon',
            titleColor: '#573344',
            title: 'Hazardous'
        }
    },

    updateTimer: null,

    // { city, country, aqius } of the last successful request
    airData: null,

    updatedAt: 0,

    getStyles: function() {
        return [this.file('public/style.css')];
    },

    start: function() {
        if (!this.config.key) {
            Log.error(`${this.modName}: set key to your IQAir API key`);
            return;
        }
        this.requestData();
    },

    stop: function() {
        clearTimeout(this.updateTimer);
    },

    requestData: function() {
        const { key, coordinates } = this.config;
        this.sendSocketNotification('IQAIR_GET_DATA', {
            identifier: this.identifier,
            key,
            lat: coordinates?.lat,
            lon: coordinates?.lon,
        });
        this.scheduleRequest(this.getUpdateTime());
        // Dims the module even if the server never answers.
        if (this.airData && this.isStale()) {
            this.updateDom();
        }
    },

    scheduleRequest: function(minutes) {
        clearTimeout(this.updateTimer);
        this.updateTimer = setTimeout(() => this.requestData(), minutes * 60 * 1000);
    },

    // Minutes.
    getUpdateTime: function() {
        const requested = Number(this.config.updateTime) || this.defaults.updateTime;
        return Math.max(requested, AIR_QUALITY_MIN_UPDATE_TIME);
    },

    socketNotificationReceived: function(notification, payload) {
        if (payload?.identifier !== this.identifier) {
            return;
        }
        if (notification === 'IQAIR_DATA') {
            const { city, country, aqius } = payload;
            this.airData = { city, country, aqius };
            this.updatedAt = Date.now();
            this.updateDom();
        } else if (notification === 'IQAIR_ERROR') {
            // Keep showing the last data.
            this.scheduleRequest(AIR_QUALITY_MIN_UPDATE_TIME);
            this.updateDom();
        }
    },

    isStale: function(now = Date.now()) {
        return now - this.updatedAt > (this.getUpdateTime() + AIR_QUALITY_STALE_AFTER) * 60 * 1000;
    },

    getDom: async function() {
        const wrapper = document.createElement("div");
        wrapper.className = `${this.modName}__wrapper`;
        if (!this.airData) {
            return wrapper;
        }

        // The texts come from the API, so they must not be inserted as HTML.
        const { aqius, city, country } = this.airData;
        const qualityItem = this.getCurrentStatus(aqius);
        const createElement = (tag, name, text = '') => {
            const element = document.createElement(tag);
            element.className = `${this.modName}__${name}`;
            element.textContent = text;
            return element;
        };

        const container = document.createElement("div");
        container.className = this.getContainerClasses();
        container.style.cssText = this.getContainerStyles(qualityItem);

        const icon = createElement("div", "icon");
        icon.innerHTML = await this.getIconSVG(qualityItem.imgColor);
        const qualityBlock = createElement("div", "quality-block");
        qualityBlock.append(icon, createElement("h2", "number", aqius));

        container.append(
            createElement("h1", "title", qualityItem.title),
            qualityBlock,
            createElement("div", "location", `${city} ${country}`)
        );
        wrapper.appendChild(container);
        return wrapper;
    },

    getCurrentStatus: function(pollutionLevel) {
        return Object.values(this.qualityList).find(({ endPoints }) => pollutionLevel <= endPoints);
    },

    getIconSVG: async function(svgKey) {
        try {
            const response = await fetch(`/${this.modName}/ic-face-${svgKey}.svg`);
            if (!response.ok) {
                throw new Error(`Response status: ${response.status}`);
            }
            return await response.text();
        } catch (e) {
            Log.error(e);
            return '';
        }
    },

    getContainerClasses: function() {
        const coloredClass = this.config.isColored ? `${this.modName}__container--colored` : '';
        const staleClass = this.isStale() ? `${this.modName}__container--stale` : '';
        return `${this.modName}__container ${coloredClass} ${staleClass}`;
    },

	getContainerStyles: function(qualityItem) {
		return this.config.isColored ?
		`
			background-color: ${qualityItem.bgColor};
			border-color: ${qualityItem.bgColor};
			color: ${qualityItem.titleColor};
		` :
		'';
	},
});
