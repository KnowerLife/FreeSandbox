use bevy::prelude::*;
use std::time::Duration;
use bevy::time::TimeUpdateStrategy;

#[derive(Component)]
pub struct Position(pub Vec2);

#[derive(Component)]
pub struct Velocity(pub Vec2);

#[derive(Component)]
pub struct Ember;

#[derive(Component)]
pub struct Herder;

#[derive(Component)]
pub struct Collected;

#[derive(Resource)]
pub struct Score(pub u32);

/// Written by `count_collected`; lets callers see what the Resolve set saw this frame.
#[derive(Resource, Default)]
pub struct CollectedCount(pub u32);

#[derive(Resource)]
pub struct Arena {
    pub half: Vec2,
}

#[derive(SystemSet, Debug, Clone, PartialEq, Eq, Hash)]
pub enum Sim {
    Move,
    Resolve,
}

const EMBER_COUNT: u32 = 5;
const COLLECT_RADIUS: f32 = 12.0;

pub fn setup(mut commands: Commands) {
    commands.spawn((Herder, Position(Vec2::ZERO), Velocity(Vec2::new(10.0, 0.0))));

    let embers = [
        Vec2::new(5.0, 0.0),
        Vec2::new(50.0, 0.0),
        Vec2::new(0.0, 50.0),
        Vec2::new(-50.0, 0.0),
        Vec2::new(0.0, -50.0),
    ];
    for pos in embers {
        commands.spawn((Ember, Position(pos), Velocity(Vec2::ZERO)));
    }
}

pub fn movement(time: Res<Time>, mut q: Query<(&Velocity, &mut Position)>) {
    let dt = time.delta_secs();
    for (vel, mut pos) in &mut q {
        pos.0 += vel.0 * dt;
    }
}

pub fn clamp_to_arena(arena: Res<Arena>, mut q: Query<&mut Position>) {
    for mut pos in &mut q {
        pos.0 = pos.0.clamp(-arena.half, arena.half);
    }
}

pub fn collect(
    mut commands: Commands,
    mut score: ResMut<Score>,
    herder: Query<&Position, (With<Herder>, Without<Ember>)>,
    embers: Query<(Entity, &Position), (With<Ember>, Without<Collected>, Without<Herder>)>,
) {
    let Ok(herder_pos) = herder.single() else {
        return;
    };
    for (entity, ember_pos) in &embers {
        if herder_pos.0.distance(ember_pos.0) <= COLLECT_RADIUS {
            commands.entity(entity).insert(Collected);
            score.0 += 1;
        }
    }
}

// Runs after `collect` in a chain, so the Collected markers inserted by collect's
// Commands are already applied when this system queries them (same frame).
pub fn count_collected(collected: Query<(), With<Collected>>, mut count: ResMut<CollectedCount>) {
    count.0 = collected.iter().count() as u32;
}

fn below_max(score: Res<Score>) -> bool {
    score.0 < EMBER_COUNT
}

pub struct HerdPlugin;

impl Plugin for HerdPlugin {
    fn build(&self, app: &mut App) {
        // Resources go in at build time, so they exist before the first update.
        app.insert_resource(Score(0))
            .init_resource::<CollectedCount>()
            .insert_resource(Arena {
                half: Vec2::new(100.0, 100.0),
            })
            .configure_sets(Update, (Sim::Move, Sim::Resolve).chain())
            .add_systems(Startup, setup)
            .add_systems(Update, (movement, clamp_to_arena).chain().in_set(Sim::Move))
            .add_systems(
                Update,
                (collect.run_if(below_max), count_collected)
                    .chain()
                    .in_set(Sim::Resolve),
            );
    }
}

pub fn build_app() -> App {
    let mut app = App::new();
    app.add_plugins(MinimalPlugins)
        .add_plugins(HerdPlugin)
        .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)));
    app
}
