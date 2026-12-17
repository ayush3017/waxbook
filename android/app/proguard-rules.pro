# Keep Capacitor core, plugins, and @PluginMethod bridge entries if R8 minification is enabled
-keepattributes *Annotation*
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.cozypuzzleworks.waxbook.** { *; }
