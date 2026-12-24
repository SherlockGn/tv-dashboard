package com.example.tvdash

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoteKeyTest {

    @Test
    fun mapsDirectionKeys() {
        assertEquals(RemoteKey.UP, RemoteKey.name(RemoteKey.KEY_DPAD_UP))
        assertEquals(RemoteKey.DOWN, RemoteKey.name(RemoteKey.KEY_DPAD_DOWN))
        assertEquals(RemoteKey.LEFT, RemoteKey.name(RemoteKey.KEY_DPAD_LEFT))
        assertEquals(RemoteKey.RIGHT, RemoteKey.name(RemoteKey.KEY_DPAD_RIGHT))
    }

    @Test
    fun mapsEnterSpaceAndDpadCenterToCenter() {
        assertEquals(RemoteKey.CENTER, RemoteKey.name(RemoteKey.KEY_DPAD_CENTER))
        assertEquals(RemoteKey.CENTER, RemoteKey.name(RemoteKey.KEY_ENTER))
        assertEquals(RemoteKey.CENTER, RemoteKey.name(RemoteKey.KEY_SPACE))
    }

    @Test
    fun mapsMediaPlayPause() {
        assertEquals(RemoteKey.PLAY_PAUSE, RemoteKey.name(RemoteKey.KEY_MEDIA_PLAY_PAUSE))
    }

    @Test
    fun unknownKeyIsNotHandled() {
        assertNull(RemoteKey.name(9999))
        assertNull(RemoteKey.name(0))
    }

    @Test
    fun backKeyIsDetected() {
        assertTrue(RemoteKey.isBack(RemoteKey.KEY_BACK))
        assertFalse(RemoteKey.isBack(RemoteKey.KEY_DPAD_DOWN))
    }

    @Test
    fun menuKeyTriggersReload() {
        assertTrue(RemoteKey.isReload(RemoteKey.KEY_MENU))
        assertFalse(RemoteKey.isReload(RemoteKey.KEY_DPAD_CENTER))
        assertFalse(RemoteKey.isReload(RemoteKey.KEY_BACK))
    }

    @Test
    fun keyCodesMatchAndroidKeyEvent() {
        // android.view.KeyEvent 的官方数值，WebView 侧按这些值分派
        assertEquals(4, RemoteKey.KEY_BACK)
        assertEquals(19, RemoteKey.KEY_DPAD_UP)
        assertEquals(20, RemoteKey.KEY_DPAD_DOWN)
        assertEquals(21, RemoteKey.KEY_DPAD_LEFT)
        assertEquals(22, RemoteKey.KEY_DPAD_RIGHT)
        assertEquals(23, RemoteKey.KEY_DPAD_CENTER)
    }
}
