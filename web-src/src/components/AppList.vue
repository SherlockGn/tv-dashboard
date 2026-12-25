<template>
    <section class="applist" :class="{ on: open }">
        <div class="al-head">
            <span class="al-title">应用</span>
        </div>
        <div class="al-grid">
            <div v-for="(a, i) in apps" :key="a.id" class="al-tile" :class="{ sel: i === index }">
                <div class="al-icon" v-html="a.icon"></div>
                <div class="al-name">{{ a.name }}</div>
            </div>
        </div>
    </section>
</template>

<script>
export default {
    name: 'AppList',
    props: {
        apps: { type: Array, required: true },
        index: { type: Number, default: 0 },
        open: { type: Boolean, default: false }
    }
};
</script>

<style scoped>

/* ---------- 应用列表 ----------
 * 仪表盘按【下】进入：一排应用图标，视频是第一个 app。
 * 在视频层（z-index 20）下面、省电层（z-index 30）上面。
 */
.applist {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: none;
    background: var(--plane);
    z-index: 15;
}

.applist.on {
    display: block;
}

.al-head {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5.5vw;
    padding: 1.8vw 2.6vw 0 2.6vw;
    display: flex;
    align-items: baseline;
}

.al-title {
    font-size: 13px;
    font-size: 1.35vw;
    letter-spacing: 0.4em;
    color: var(--ink-3);
}

/* 每行最多 5 个（5 × 11.6vw = 58vw，留点余量防亚像素取整换行），
 * 9 个 app 正好排成 5 + 4 两行，第二行居中。 */
.al-grid {
    position: absolute;
    top: 12vw;
    left: 50%;
    width: 59vw;
    transform: translateX(-50%);
    text-align: center;
}

.al-tile {
    display: inline-block;
    vertical-align: top;
    width: 10.4vw;
    margin: 0 0.6vw 2vw 0.6vw;
    padding: 1.4vw 0 1.1vw 0;
    border: 1px solid var(--hairline);
    border-radius: 1vw;
    background: rgba(255, 255, 255, 0.05);
    color: var(--ink-2);
    text-align: center;
}

.al-tile.sel {
    color: var(--ink-1);
    border-color: var(--accent);
    background: rgba(57, 135, 229, 0.18);
}

.al-icon {
    height: 3.6vw;
    margin-bottom: 0.5vw;
    line-height: 0;
}

.al-icon >>> svg {
    width: 3.6vw;
    height: 3.6vw;
}

.al-name {
    font-size: 12px;
    font-size: 1.2vw;
    letter-spacing: 0.02em;
}
</style>
