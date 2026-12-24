package com.example.tvdash

/**
 * 遥控器按键 → 传给网页的事件名。
 *
 * 这里刻意用字面量而不是 android.view.KeyEvent 常量：android.jar 在 JVM 单元测试里
 * 只有 stub，直接引用框架常量会让测试跑不起来。数值与 KeyEvent 官方定义一致：
 * BACK=4, DPAD_UP=19, DPAD_DOWN=20, DPAD_LEFT=21, DPAD_RIGHT=22, DPAD_CENTER=23,
 * SPACE=62, ENTER=66, MEDIA_PLAY_PAUSE=85
 */
object RemoteKey {

    const val KEY_BACK = 4
    const val KEY_DPAD_UP = 19
    const val KEY_DPAD_DOWN = 20
    const val KEY_DPAD_LEFT = 21
    const val KEY_DPAD_RIGHT = 22
    const val KEY_DPAD_CENTER = 23
    const val KEY_SPACE = 62
    const val KEY_ENTER = 66
    const val KEY_MENU = 82
    const val KEY_MEDIA_PLAY_PAUSE = 85

    const val UP = "UP"
    const val DOWN = "DOWN"
    const val LEFT = "LEFT"
    const val RIGHT = "RIGHT"
    const val CENTER = "CENTER"
    const val PLAY_PAUSE = "PLAY_PAUSE"

    /** 返回 null 表示这个键不归仪表盘管，交给系统处理。 */
    fun name(keyCode: Int): String? = when (keyCode) {
        KEY_DPAD_UP -> UP
        KEY_DPAD_DOWN -> DOWN
        KEY_DPAD_LEFT -> LEFT
        KEY_DPAD_RIGHT -> RIGHT
        KEY_DPAD_CENTER, KEY_ENTER, KEY_SPACE -> CENTER
        KEY_MEDIA_PLAY_PAUSE -> PLAY_PAUSE
        else -> null
    }

    fun isBack(keyCode: Int): Boolean = keyCode == KEY_BACK

    /** 遥控器菜单键：重新连接服务器加载仪表盘。 */
    fun isReload(keyCode: Int): Boolean = keyCode == KEY_MENU
}
