// Lantern Courier: the dock keeper briefs you before the night run.
-> dock
VAR lanterns_promised = 1

=== dock ===
The dock keeper hands you a lantern. "The east pier is dark again."
* [Take one lantern] "One is plenty," you say.
    ~ lanterns_promised = 1
    -> go
* [Take three lanterns] "I can carry three," you say.
    ~ lanterns_promised = 3
    -> go
* [Ask about the tide] "Tide turns at the ninth bell. Be quick."
    -> dock

=== go ===
"Deliver {lanterns_promised} before the tide, then." #start
-> END
