package com.cozypuzzleworks.waxbook;

import static org.junit.Assert.*;
import java.time.Instant;
import org.junit.Test;

public class WeeklyRushTest {
    @Test
    public void checksWeekAfterAuthenticationInWinterAndSummer() {
        for (String iso : new String[]{"2027-01-03T07:00:00Z", "2027-07-04T07:00:00Z"}) {
            long start = Instant.parse(iso).toEpochMilli();
            long next = start + 7L * 86400000;
            assertFalse(WaxbookLeaderboardPlugin.currentWeek(start, start - 1));
            assertTrue(WaxbookLeaderboardPlugin.currentWeek(start, start));
            assertTrue(WaxbookLeaderboardPlugin.currentWeek(start, next - 1));
            assertFalse(WaxbookLeaderboardPlugin.currentWeek(start, next));
            assertFalse(WaxbookLeaderboardPlugin.currentWeek(start + 1000, start + 1000));
        }
    }
}
