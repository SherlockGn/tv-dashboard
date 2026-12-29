<template>
    <transition name="toastfade">
        <div class="toast" v-if="visible"><span>{{ msg }}</span></div>
    </transition>
</template>

<script>
/* 大字提示：切播放模式这类「按一下就有反馈」的动作。
 *
 * 父组件改 msg 就弹出来，1.6 秒后自己消失。父组件不用管定时器。
 */
export default {
    name: 'Toast',
    props: {
        msg: { type: String, default: '' }
    },
    data() {
        return { visible: false };
    },
    watch: {
        msg(v) {
            clearTimeout(this._timer);
            if (!v) {
                this.visible = false;
                return;
            }
            this.visible = true;
            this._timer = setTimeout(() => {
                this.visible = false;
            }, 1600);
        }
    },
    beforeDestroy() {
        clearTimeout(this._timer);
    }
};
</script>

<style scoped>
.toast {
    position: absolute;
    left: 0;
    right: 0;
    top: 70%;
    text-align: center;
    pointer-events: none;
    z-index: 40;
}

.toast span {
    display: inline-block;
    padding: 0.5vw 1.5vw;
    border-radius: 0.9vw;
    border: 0.15vw solid var(--accent);
    background: rgba(8, 10, 18, 0.72);
    font-size: 2.2vw;
    line-height: 1.25;
    color: #fff;
    text-shadow: 0 0.2vw 0.8vw rgba(0, 0, 0, 0.8);
}

.toastfade-enter-active,
.toastfade-leave-active {
    transition: opacity 0.3s ease;
}

.toastfade-enter,
.toastfade-leave-to {
    opacity: 0;
}
</style>
