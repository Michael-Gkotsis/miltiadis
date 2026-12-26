# M16 demo: several packs as one map

For the owner. About 15 minutes, on Windows with the installed application.
Packs that lie side by side are drawn as one map. You work in one of them, change to another with a press, join two
into one, and make several packs at once from files that cover a large area.

No source code and no command line are needed. Turn the network off before you start.

## Before you start

You need two packs that touch or overlap, and one or more files with heights that cover more than 100 km. The agent
in the project gives you both.

## Step 1: two packs on one map

1. Open the panel **Pack** and open both packs, one after the other.
2. Under **On the map** both are listed. The one with the yellow mark says **working here**. On the map its edge is
   yellow, that of the other one blue.
3. Press the eye of the other pack: it leaves the map. Press it again.

## Step 2: change the pack that you work in

1. Press on the other pack on the map. A card says how large it is, how fine its heights are and its zone.
2. Press **Work here**. The yellow edge moves. Your drawings stay where they are.

## Step 3: a view that the edge cuts off

1. Press `S` and press a place close to the edge between the packs.
2. The card says **Cut off at the edge of** the pack, and how much is missing. Nothing beyond the edge is guessed.
3. Where the other pack holds the whole view, the card offers **Work in** it: press it, and the view is whole. Where
   neither holds all of it, the card offers to join the two.

## Step 4: join the two

1. Press **Join packs…** in the panel, or **Join with** the other pack on a card that offers it.
2. Pull the corners over the ground that you need. The window says how the heights get into the new pack, which error it
   will state and how much ground has no heights.
3. Press **Join**, then **Open pack**. Ask for the same view again: it goes on over the former edge.

## Step 5: a large area

1. Drop the files on the window and press **Next**. Blue lines show where the area is cut, with the number of packs.
2. Give it a name and press **Build**. After the first pack press **Stop building**, then **Back** and **Cancel**.
3. Press **New pack from files…** again. The area stands under **Large areas that are not finished**. Press **Go on…**,
   then **Build**: the finished pack is not built again.
4. Press **Open area**. All packs lie on the map, with a coarse map of the whole under them.

## What it does not do

- A calculation works in one pack at a time. Joining is the way over an edge.
- The search for places covers the pack that you work in.
- Seen from far away, only the edges of the packs and the coarse map are drawn.
- A video whose views need more than 12 packs beside the open one is not saved, and says so.
