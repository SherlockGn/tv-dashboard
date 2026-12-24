import VideosApp from './VideosApp.vue';
import SlidingPuzzle from './SlidingPuzzle.vue';
import PhotosApp from './PhotosApp.vue';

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
    },
    {
        id: 'puzzle',
        name: '华容道',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="6" y="6" width="36" height="36" rx="5" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M18 6v36M30 6v36M6 18h36M6 30h36" stroke="currentColor" stroke-width="2"/></svg>',
        component: SlidingPuzzle
    },
    {
        id: 'photos',
        name: '照片',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="5" y="11" width="38" height="26" rx="4" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M5 32l10-9 8 7 7-6 13 11" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' +
            '<circle cx="17" cy="19" r="3.4" stroke="currentColor" stroke-width="2.2"/></svg>',
        component: PhotosApp
    }
];
