import VideosApp from './VideosApp.vue';

/* 应用注册表：加一个 app 就在这加一项。
 * 每项：{ id, name, icon(内联 SVG 字符串), component }
 */
export const APPS = [
    {
        id: 'videos',
        name: '视频',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="4" y="8" width="40" height="32" rx="6" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M20 17l12 7-12 7V17z" fill="currentColor"/></svg>',
        component: VideosApp
    }
];
