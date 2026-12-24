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
        <div class="al-hint">左右选择 · OK 打开 · 返回退出</div>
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
