using Godot;

public partial class Main : Node2D
{
    public override void _Ready()
    {
        var scene = GD.Load<PackedScene>("res://beacon.tscn");
        for (int i = 0; i < 3; i++)
        {
            var beacon = scene.Instantiate<Beacon>();
            beacon.Position = new Vector2(120 + i * 200, 180);
            AddChild(beacon);
        }

        var label = new Label();
        label.Text = "Beacon Keeper";
        label.Position = new Vector2(16, 16);
        AddChild(label);
    }
}
