package io.github.ivantw829.exchangerate;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        applySystemFontScale();
    }

    @Override
    public void onResume() {
        super.onResume();
        // 使用者可能在背景時調整過系統字型大小
        applySystemFontScale();
    }

    /** 讓網頁文字跟著 Android「字型大小」無障礙設定縮放 */
    private void applySystemFontScale() {
        if (bridge == null || bridge.getWebView() == null) return;
        WebSettings settings = bridge.getWebView().getSettings();
        float scale = getResources().getConfiguration().fontScale;
        settings.setTextZoom(Math.round(scale * 100));
    }
}
