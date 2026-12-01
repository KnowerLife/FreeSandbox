using Godot;

public partial class TestRunner : Node
{
    private int _failed;

    private void Check(string name, bool ok, string detail = "")
    {
        if (ok) GD.Print($"PASS {name}");
        else { _failed++; GD.Print($"FAIL {name}: {detail}"); }
    }

    public override async void _Ready()
    {
        // 1. [Export] default
        var h = new Health();
        Check("export_default", h.MaxHealth == 100, $"MaxHealth={h.MaxHealth}");

        // 2. GetNode<T> finds typed child
        var beaconScene = GD.Load<PackedScene>("res://beacon.tscn");
        var beacon = beaconScene.Instantiate<Beacon>();
        AddChild(beacon);
        var child = beacon.GetNode<Health>("Health");
        Check("getnode_typed", child is Health, "child not Health");

        // 3. TakeDamage clamps at 0 and emits HealthChanged with right args
        int lastCur = -1, lastMax = -1;
        child.HealthChanged += (cur, max) => { lastCur = cur; lastMax = max; };
        child.TakeDamage(30);
        Check("damage_emits", lastCur == 70 && lastMax == 100, $"cur={lastCur} max={lastMax}");
        child.TakeDamage(1000);
        Check("damage_clamps", child.Current == 0, $"current={child.Current}");

        // 4. Died emitted exactly once
        // (fresh node: the one above is already dead and ignores damage)
        var fresh = new Health { MaxHealth = 100 };
        AddChild(fresh);
        int diedCount = 0;
        fresh.Died += () => diedCount++;
        fresh.TakeDamage(60);
        fresh.TakeDamage(60);
        fresh.TakeDamage(60);
        Check("died_once", diedCount == 1, $"count={diedCount}");

        // 5. Disconnecting C# event stops callbacks
        int after = 0;
        void Handler(int c, int m) => after++;
        child.HealthChanged += Handler;
        child.Heal(5);
        child.HealthChanged -= Handler;
        child.Heal(5);
        Check("disconnect_stops", after == 1, $"after={after}");

        // 6. PackedScene instancing gives Beacon with Health
        var b2 = beaconScene.Instantiate<Beacon>();
        AddChild(b2);
        Check("instance_beacon", b2 is Beacon && b2.GetNodeOrNull<Health>("Health") != null, "missing");

        // 7. _Process receives double delta; accumulator > 0 and float after cast
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        Check("process_accum", beacon.Accum > 0f, $"accum={beacon.Accum}");
        Check("accum_is_float", beacon.Accum is float, beacon.Accum.GetType().Name);

        // 8. Call into GDScript
        var spawner = new Node { Name = "Spawner" };
        spawner.SetScript(GD.Load("res://spawner.gd"));
        AddChild(spawner);
        Variant r = spawner.Call("make_label", "x");
        Check("gdscript_call", r.AsString() == "label:x", r.AsString());

        // 9. Connect to GDScript signal with Callable.From
        int pinged = -1;
        spawner.Connect("pinged", Callable.From((int v) => pinged = v));
        spawner.Call("fire", 42);
        Check("gdscript_signal", pinged == 42, $"pinged={pinged}");

        // 10. SignalName / MethodName constants
        Check("signalname_const", Health.SignalName.HealthChanged == "HealthChanged", Health.SignalName.HealthChanged);
        Check("methodname_const", Health.MethodName.TakeDamage == "TakeDamage", Health.MethodName.TakeDamage);

        // 11. IsInstanceValid after QueueFree + frame
        var tmp = new Node();
        AddChild(tmp);
        tmp.QueueFree();
        await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);
        Check("freed_invalid", !GodotObject.IsInstanceValid(tmp), "still valid");

        // 12. Vector2 math and Mathf
        var v = new Vector2(3, 4);
        Check("vector_math", Mathf.IsEqualApprox(v.Length(), 5f), v.Length().ToString());
        Check("mathf_clamp", Mathf.Clamp(15, 0, 10) == 10, "clamp failed");

        GetTree().Quit(_failed > 0 ? 1 : 0);
    }
}
