package com.cozypuzzleworks.waxbook;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

public final class WaxbookApplication extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        if (!getString(R.string.game_services_project_id).isEmpty()) {
            PlayGamesSdk.initialize(this);
        }
    }
}
