use bevy::prelude::*;
use ember_herd::*;
use bevy::time::TimeUpdateStrategy;
use std::time::Duration;

#[derive(Component)]
struct Spark;

#[derive(Resource, Default)]
struct Seen {
    in_spawner: usize,
    after: usize,
}

fn spawn_spark(mut commands: Commands, q: Query<(), With<Spark>>, mut seen: ResMut<Seen>) {
    commands.spawn(Spark);
    seen.in_spawner = q.iter().count();
}

fn see_spark(q: Query<(), With<Spark>>, mut seen: ResMut<Seen>) {
    seen.after = q.iter().count();
}

fn main() {
    let mut failed = 0u32;
    let mut total = 0u32;

    macro_rules! check {
        ($name:expr, $body:expr) => {{
            total += 1;
            let r: Result<(), String> = (|| $body)();
            match r {
                Ok(()) => println!("PASS {}", $name),
                Err(detail) => {
                    println!("FAIL {}: {}", $name, detail);
                    failed += 1;
                }
            }
        }};
    }

    check!("startup_spawns_herder_and_embers", {
        let mut app = build_app();
        app.update();
        let world = app.world_mut();
        let herders = world
            .query_filtered::<Entity, With<Herder>>()
            .iter(world)
            .count();
        let embers = world
            .query_filtered::<Entity, With<Ember>>()
            .iter(world)
            .count();
        if herders == 1 && embers == 5 {
            Ok(())
        } else {
            Err(format!("herders={herders} embers={embers}"))
        }
    });

    check!("movement_frame_rate_independent", {
        let mut a = build_app();
        a.insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)));
        a.update();
        for _ in 0..62 {
            a.update();
        }
        let pa = a
            .world_mut()
            .query_filtered::<&Position, With<Herder>>()
            .single(a.world())
            .map(|p| p.0)
            .map_err(|e| format!("{e}"))?;

        let mut b = build_app();
        b.insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(33)));
        b.update();
        for _ in 0..30 {
            b.update();
        }
        let pb = b
            .world_mut()
            .query_filtered::<&Position, With<Herder>>()
            .single(b.world())
            .map(|p| p.0)
            .map_err(|e| format!("{e}"))?;

        let da = pa.length();
        let db = pb.length();
        let diff = (da - db).abs() / da.max(1e-6);
        if diff < 0.01 {
            Ok(())
        } else {
            Err(format!("dist16={da} dist33={db} rel={diff}"))
        }
    });

    check!("delta_secs_is_f32_seconds", {
        let mut app = build_app();
        app.update(); // the first update has no previous instant, so delta is 0
        let first = app.world().resource::<Time>().delta_secs();
        app.update();
        let dt: f32 = app.world().resource::<Time>().delta_secs();
        if first == 0.0 && (dt - 0.016).abs() < 1e-6 {
            Ok(())
        } else {
            Err(format!("first={first} second={dt}"))
        }
    });

    check!("arena_clamp", {
        let mut app = build_app();
        app.update();
        let e = app
            .world_mut()
            .spawn((Position(Vec2::new(500.0, -500.0)), Velocity(Vec2::ZERO)))
            .id();
        app.update();
        let pos = app
            .world()
            .get::<Position>(e)
            .map(|p| p.0)
            .ok_or_else(|| "missing position".to_string())?;
        let half = app.world().resource::<Arena>().half;
        if pos.x <= half.x && pos.y >= -half.y {
            Ok(())
        } else {
            Err(format!("pos={pos:?} half={half:?}"))
        }
    });

    check!("with_without_filters_exclude_herder", {
        let mut app = build_app();
        app.update();
        let world = app.world_mut();
        let embers = world
            .query_filtered::<Entity, (With<Ember>, Without<Herder>)>()
            .iter(world)
            .count();
        let herders = world
            .query_filtered::<Entity, (With<Herder>, Without<Ember>)>()
            .iter(world)
            .count();
        if embers == 5 && herders == 1 {
            Ok(())
        } else {
            Err(format!("embers={embers} herders={herders}"))
        }
    });

    check!("collect_increments_once_per_ember", {
        let mut app = build_app();
        app.update();
        // Move herder onto the first ember at (5,0): herder starts at 0 with vel 10.
        // After one 16ms frame herder is at 0.16; distance to (5,0) is 4.84 <= 12.
        app.update();
        let score = app.world().resource::<Score>().0;
        if score == 1 {
            Ok(())
        } else {
            Err(format!("score={score}"))
        }
    });

    check!("no_double_count_across_frames", {
        let mut app = build_app();
        app.update();
        for _ in 0..10 {
            app.update();
        }
        let score = app.world().resource::<Score>().0;
        let collected = app
            .world_mut()
            .query_filtered::<Entity, With<Collected>>()
            .iter(app.world())
            .count() as u32;
        if score == collected {
            Ok(())
        } else {
            Err(format!("score={score} collected={collected}"))
        }
    });

    check!("collected_excluded_by_without", {
        let mut app = build_app();
        app.update();
        app.update();
        let world = app.world_mut();
        let uncollected = world
            .query_filtered::<Entity, (With<Ember>, Without<Collected>)>()
            .iter(world)
            .count();
        let collected = world
            .query_filtered::<Entity, (With<Ember>, With<Collected>)>()
            .iter(world)
            .count();
        if uncollected + collected == 5 && collected >= 1 {
            Ok(())
        } else {
            Err(format!("uncollected={uncollected} collected={collected}"))
        }
    });

    check!("run_condition_stops_at_max", {
        let mut app = build_app();
        app.update();
        // Pretend the round is won, then park the herder on an uncollected ember:
        // with the run condition false, collect must not run at all.
        app.world_mut().resource_mut::<Score>().0 = 5;
        let target = Vec2::new(0.0, 50.0);
        let mut q = app.world_mut().query_filtered::<(&mut Position, &mut Velocity), With<Herder>>();
        for (mut p, mut v) in q.iter_mut(app.world_mut()) {
            p.0 = target;
            v.0 = Vec2::ZERO;
        }
        for _ in 0..3 {
            app.update();
        }
        let mut eq = app.world_mut().query_filtered::<&Position, (With<Ember>, With<Collected>)>();
        let hit = eq.iter(app.world()).any(|p| p.0 == target);
        let score = app.world().resource::<Score>().0;
        if !hit && score == 5 {
            Ok(())
        } else {
            Err(format!("collected_at_target={hit} score={score}"))
        }
    });

    check!("system_order_count_sees_collect", {
        let mut app = build_app();
        app.update(); // herder at 0,0 is within 12 of the ember at 5,0
        let score = app.world().resource::<Score>().0;
        let seen = app.world().resource::<CollectedCount>().0;
        if score == 1 && seen == 1 {
            Ok(())
        } else {
            Err(format!("score={score} count_collected saw {seen}"))
        }
    });

    check!("resource_read_write", {
        let mut app = build_app();
        app.update();
        let before = app.world().resource::<Score>().0;
        app.world_mut().resource_mut::<Score>().0 += 7;
        let after = app.world().resource::<Score>().0;
        if after == before + 7 {
            Ok(())
        } else {
            Err(format!("before={before} after={after}"))
        }
    });

    check!("commands_deferred_until_system_ends", {
        // A system that spawns through Commands cannot see the new entity itself;
        // a system chained after it can, in the same update (sync point).
        let mut app = build_app();
        app.insert_resource(Seen::default());
        app.add_systems(Update, (spawn_spark, see_spark).chain());
        app.update();
        let s = app.world().resource::<Seen>();
        if s.in_spawner == 0 && s.after == 1 {
            Ok(())
        } else {
            Err(format!("in_spawner={} after={}", s.in_spawner, s.after))
        }
    });

    check!("despawn_removes_components", {
        let mut app = build_app();
        app.update();
        let e = app
            .world_mut()
            .spawn((Position(Vec2::ZERO), Velocity(Vec2::ZERO)))
            .id();
        app.world_mut().entity_mut(e).despawn();
        if app.world().get::<Position>(e).is_none() {
            Ok(())
        } else {
            Err("position still present".to_string())
        }
    });

    check!("resources_exist_after_build", {
        let app = build_app();
        if app.world().get_resource::<Score>().is_some()
            && app.world().get_resource::<Arena>().is_some()
        {
            Ok(())
        } else {
            Err("missing resource".to_string())
        }
    });

    check!("arena_resource_half", {
        let app = build_app();
        let half = app.world().resource::<Arena>().half;
        if half == Vec2::new(100.0, 100.0) {
            Ok(())
        } else {
            Err(format!("half={half:?}"))
        }
    });

    println!("{}/{} checks passed", total - failed, total);
    if failed > 0 {
        std::process::exit(1);
    }
}
