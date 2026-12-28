import VideosApp from './VideosApp.vue';
import MusicApp from './MusicApp.vue';
import PhotosApp from './PhotosApp.vue';
import SlidingPuzzle from './SlidingPuzzle.vue';
import TetrisApp from './TetrisApp.vue';
import SnakeApp from './SnakeApp.vue';
import MinesweeperApp from './MinesweeperApp.vue';
import G2048App from './G2048App.vue';
import MemoryApp from './MemoryApp.vue';
import GomokuApp from './GomokuApp.vue';
import CalendarPuzzleApp from './CalendarPuzzleApp.vue';
import CalendarApp from './CalendarApp.vue';
import WordGuessApp from './WordGuessApp.vue';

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
        id: 'music',
        name: '音乐',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<path d="M19 34V13l17-4v21" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>' +
            '<circle cx="15" cy="34" r="5" stroke="currentColor" stroke-width="2.6"/>' +
            '<circle cx="32" cy="30" r="5" stroke="currentColor" stroke-width="2.6"/></svg>',
        component: MusicApp
    },
    {
        id: 'photos',
        name: '照片',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="5" y="11" width="38" height="26" rx="4" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M5 32l10-9 8 7 7-6 13 11" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' +
            '<circle cx="17" cy="19" r="3.4" stroke="currentColor" stroke-width="2.2"/></svg>',
        component: PhotosApp
    },
    {
        id: 'calendar',
        name: '日历',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="6" y="9" width="36" height="33" rx="4" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M6 19h36M15 5v8M33 5v8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
            '<circle cx="15" cy="27" r="2.2" fill="currentColor"/>' +
            '<circle cx="24" cy="27" r="2.2" fill="currentColor"/>' +
            '<circle cx="33" cy="27" r="2.2" fill="currentColor"/>' +
            '<circle cx="15" cy="35" r="2.2" fill="currentColor"/></svg>',
        component: CalendarApp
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
        id: 'tetris',
        name: '方块',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="6" y="6" width="12" height="12" rx="1.6" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="18" y="6" width="12" height="12" rx="1.6" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="30" y="6" width="12" height="12" rx="1.6" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="18" y="18" width="12" height="12" rx="1.6" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="6" y="18" width="12" height="12" rx="1.6" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="30" y="18" width="12" height="12" rx="1.6" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="18" y="30" width="12" height="12" rx="1.6" stroke="currentColor" stroke-width="2.4"/></svg>',
        component: TetrisApp
    },
    {
        id: 'snake',
        name: '贪吃蛇',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<path d="M8 34h10a6 6 0 006-6v-8a6 6 0 016-6h4" stroke="currentColor" stroke-width="2.8" ' +
            'stroke-linecap="round" stroke-linejoin="round"/>' +
            '<circle cx="37" cy="14" r="3.4" fill="currentColor"/>' +
            '<path d="M8 40h26" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity="0.5"/></svg>',
        component: SnakeApp
    },
    {
        id: 'minesweeper',
        name: '扫雷',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<circle cx="24" cy="24" r="8" stroke="currentColor" stroke-width="2.6"/>' +
            '<path d="M24 6v8M24 34v8M6 24h8M34 24h8M11 11l6 6M31 31l6 6M37 11l-6 6M17 31l-6 6" ' +
            'stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
        component: MinesweeperApp
    },
    {
        id: 'g2048',
        name: '2048',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="6" y="6" width="17" height="17" rx="2" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="25" y="6" width="17" height="17" rx="2" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="6" y="25" width="17" height="17" rx="2" stroke="currentColor" stroke-width="2.4"/>' +
            '<rect x="25" y="25" width="17" height="17" rx="2" fill="currentColor"/></svg>',
        component: G2048App
    },
    {
        id: 'memory',
        name: '翻牌',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="6" y="14" width="22" height="26" rx="3" stroke="currentColor" stroke-width="2.4" opacity="0.55"/>' +
            '<rect x="20" y="8" width="22" height="26" rx="3" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M31 15l6 6-6 6-6-6z" fill="currentColor"/></svg>',
        component: MemoryApp
    },
    {
        id: 'gomoku',
        name: '五子棋',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<path d="M6 14h36M6 24h36M6 34h36M14 6v36M24 6v36M34 6v36" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>' +
            '<circle cx="14" cy="24" r="4.6" fill="currentColor"/>' +
            '<circle cx="24" cy="24" r="4.6" stroke="currentColor" stroke-width="2.2"/>' +
            '<circle cx="24" cy="14" r="4.6" fill="currentColor"/>' +
            '<circle cx="34" cy="24" r="4.6" stroke="currentColor" stroke-width="2.2"/>' +
            '<circle cx="34" cy="14" r="4.6" fill="currentColor"/></svg>',
        component: GomokuApp
    },
    {
        id: 'calpuzzle',
        name: '日历拼图',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="6" y="9" width="36" height="33" rx="4" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M6 19h36M15 5v8M33 5v8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
            '<rect x="12" y="25" width="8" height="6" rx="1.4" fill="currentColor"/>' +
            '<rect x="24" y="25" width="6" height="6" rx="1.4" stroke="currentColor" stroke-width="2"/>' +
            '<rect x="12" y="34" width="6" height="5" rx="1.4" stroke="currentColor" stroke-width="2"/></svg>',
        component: CalendarPuzzleApp
    },
    {
        id: 'wordguess',
        name: '猜单词',
        icon: '<svg viewBox="0 0 48 48" fill="none">' +
            '<rect x="5" y="11" width="38" height="26" rx="4" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M14 21h9M14 28h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
            '<path d="M32 18c1.6 0 2.6 1 2.6 2.4 0 2-2.6 2.6-2.6 4.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
            '<circle cx="32" cy="31.5" r="1.4" fill="currentColor"/></svg>',
        component: WordGuessApp
    }
];
