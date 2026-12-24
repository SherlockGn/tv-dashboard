/**
 * 天气 + 空气质量数据。
 *
 * 数据源（都不需要 key，实测可用）：
 *   - 位置：固定为江宁区（31.95, 118.84）
 *   - 天气：https://api.open-meteo.com/v1/forecast
 *   - 空气：https://air-quality-api.open-meteo.com/v1/air-quality
 *
 * 在服务器侧抓取并缓存，电视只要能连到这台机器就行，不要求电视能上外网。
 *
 * 注意：本机装了 MITM 代理（Steam++ 等），Node 要用系统证书才连得上这些 https 站点，
 * 所以启动服务器要加 --use-system-ca：
 *   node --use-system-ca tools/serve.js
 */
'use strict';

const https = require('https');
const http = require('http');

const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

const TTL_MS = 5 * 60 * 1000;         // 天气缓存 5 分钟（网页每 10 分钟拉一次，保证拿到的是新数据）

// 位置固定为江宁区
function defaultLoc() {
    return { city: '江宁区', lat: 31.95, lon: 118.84 };
}

let cache = null;    // { at, data }

/** WMO 天气代码 → 中文。 */
const WMO = {
    0: '晴', 1: '主要晴朗', 2: '局部多云', 3: '阴',
    45: '雾', 48: '雾凇',
    51: '小毛毛雨', 53: '毛毛雨', 55: '大毛毛雨', 56: '小冻毛毛雨', 57: '大冻毛毛雨',
    61: '小雨', 63: '中雨', 65: '大雨', 66: '小冻雨', 67: '大冻雨',
    71: '小雪', 73: '中雪', 75: '大雪', 77: '米雪',
    80: '小阵雨', 81: '中阵雨', 82: '强阵雨', 85: '小阵雪', 86: '大阵雪',
    95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '强雷雨伴冰雹'
};

function weatherText(code) {
    return WMO[code] || '未知';
}

/** US AQI → 等级文案 + 配色用的等级名。 */
function aqiInfo(aqi) {
    if (aqi === null || aqi === undefined) {
        return { text: '—', level: 'unknown' };
    }
    if (aqi <= 50) { return { text: '优', level: 'good' }; }
    if (aqi <= 100) { return { text: '良', level: 'moderate' }; }
    if (aqi <= 150) { return { text: '轻度污染', level: 'light' }; }
    if (aqi <= 200) { return { text: '中度污染', level: 'medium' }; }
    if (aqi <= 300) { return { text: '重度污染', level: 'heavy' }; }
    return { text: '严重污染', level: 'severe' };
}

function getJson(url) {
    return new Promise((resolve, reject) => {
        const lib = url.startsWith('https:') ? https : http;
        const req = lib.get(url, { headers: { 'User-Agent': 'tv-dashboard/1.0' } }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                getJson(res.headers.location).then(resolve, reject);
                return;
            }
            if (res.statusCode !== 200) {
                res.resume();
                reject(new Error('HTTP ' + res.statusCode + ' ' + url));
                return;
            }
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { body += c; });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(body));
                } catch (err) {
                    reject(new Error('返回的不是 JSON：' + url));
                }
            });
        });
        req.on('error', reject);
        req.setTimeout(10000, () => { req.destroy(new Error('请求超时：' + url)); });
    });
}

async function fetchWeather() {
    const loc = defaultLoc();
    const q = 'latitude=' + loc.lat + '&longitude=' + loc.lon + '&timezone=auto';
    const [w, a] = await Promise.all([
        getJson(WEATHER_URL + '?' + q + '&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m' +
            '&daily=temperature_2m_max,temperature_2m_min&forecast_days=1'),
        getJson(AIR_URL + '?' + q + '&current=pm2_5,european_aqi,us_aqi')
    ]);

    const cur = (w && w.current) || {};
    const air = (a && a.current) || {};
    const daily = (w && w.daily) || {};
    const tmax = daily.temperature_2m_max && daily.temperature_2m_max[0];
    const tmin = daily.temperature_2m_min && daily.temperature_2m_min[0];
    const aqi = air.us_aqi !== undefined && air.us_aqi !== null ? air.us_aqi : air.european_aqi;
    const info = aqiInfo(aqi);

    return {
        city: loc.city,
        temperature: cur.temperature_2m,
        tempMax: tmax === undefined ? null : tmax,
        tempMin: tmin === undefined ? null : tmin,
        humidity: cur.relative_humidity_2m,
        wind: cur.wind_speed_10m,
        code: cur.weather_code,
        weather: weatherText(cur.weather_code),
        aqi: aqi === undefined ? null : aqi,
        aqiText: info.text,
        aqiLevel: info.level,
        pm25: air.pm2_5,
        updated: cur.time
    };
}

/** 带缓存的取数，失败时直接抛错。 */
async function getWeather() {
    if (cache && Date.now() - cache.at < TTL_MS) {
        return cache.data;
    }
    const data = await fetchWeather();
    cache = { at: Date.now(), data };
    return data;
}

module.exports = { getWeather, fetchWeather, weatherText, aqiInfo };
