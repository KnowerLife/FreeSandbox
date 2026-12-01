// Minimal stand-ins for the Unity types the reference code names
// (Vector2 with Unity's member names, Transform, IDamageable) plus the
// gameplay hooks the examples leave to you.
using System;

public struct Vector2
{
    public float x, y;
    public Vector2(float x, float y) { this.x = x; this.y = y; }
    public float magnitude => MathF.Sqrt(x * x + y * y);
    public float sqrMagnitude => x * x + y * y;
    public Vector2 normalized { get { var m = magnitude; return m > 1e-6f ? new Vector2(x / m, y / m) : default; } }
    public static Vector2 operator +(Vector2 a, Vector2 b) => new(a.x + b.x, a.y + b.y);
    public static Vector2 operator -(Vector2 a, Vector2 b) => new(a.x - b.x, a.y - b.y);
    public static Vector2 operator *(Vector2 a, float s) => new(a.x * s, a.y * s);
    public override string ToString() => $"({x:0.##}, {y:0.##})";
}

public sealed class Transform { public Vector2 position; }

public interface IDamageable { void ApplyDamage(float amount); }

public sealed class Dummy : IDamageable
{
    public float Hp = 100f;
    public int Hits;
    public void ApplyDamage(float amount) { Hp -= amount; Hits++; }
}

public sealed class PerceptionResult
{
    public Vector2 SelfPos, PlayerPos;
    public bool SeesPlayer;
    public IDamageable Player;
}

// Leaf stubs the hybrid example names.
public sealed class MeleeCombo : Leaf
{
    public int Ticks;
    public override Status Tick(Blackboard bb, float dt) { Ticks++; bb.Set("did", "melee"); return Status.Running; }
}
public sealed class FireVolley : Leaf
{
    public int Ticks;
    public override Status Tick(Blackboard bb, float dt) { Ticks++; bb.Set("did", "ranged"); return Status.Running; }
}

public static partial class Villager
{
    public static string Last = "";
    static void Dispatch(string name) => Last = name;
}
