# Projects and versions

A project holds your work on a map. It is saved on this computer as you work, named or not.

In it are your drawings and types, your [videos](#studio), what you chose for [printing](#print), how your [map sheets](#sheets/show) are shown, the sight lines, profiles and viewsheds that you [kept](#terrain/keep), your [named views](#move/views), and where the map stood.

## Name your project {#name}

1. In the bar at the top, press the name of the project. A project without a name says {{manage-projects:unnamed}}.
2. Type the name, and press {{manage-projects:details.apply}}.

The same window has {{manage-projects:details.marking}}: a line such as who may see the map. It stands at the top of [printed sheets](#print), [pictures and videos](#studio), and is written into the files of [drawings that you export](#drawings/send). The picture of a profile carries it too. Its table does not.

## Open another project {#open}

1. Press {{key:projects}}, or open {{top-bar:words.project}} at the top and press {{manage-projects:menu.projects}}
2. Find the project and press {{manage-projects:projects.open}}.

{{start:projects}}

A project remembers its map pack and opens it, if it is on this computer. On another pack the application says so. Drawings stay at the same places, but a line along roads follows the roads of that pack, so its length can change. Kept sight lines and viewsheds are worked out again with the heights of this pack, and {{manage-projects:otherPack.show}} lists the answers that are different now.

{{manage-projects:menu.new}} in the same card, or {{key:newProject}}, begins an empty one. In the list, {{manage-projects:projects.duplicate}} makes a copy to try something out, and {{manage-projects:projects.remove}} deletes a project.

## Undo {#undo}

{{key:undo}} takes the last change of the project back and {{key:redo}} brings it again, up to 500 changes. Another project begins anew. While you draw, {{key:undo}} takes the last point instead.

## Go back to an earlier version {#versions}

The application keeps a version every 30 minutes of work, and one when a project is closed. Of these it keeps the latest 50, and the last of each day for 60 days.

1. Open {{top-bar:words.project}} at the top, and press {{manage-projects:menu.versions}}.
2. Choose a version in the list.
3. Press the button that goes back to it, or {{manage-projects:versions.openAsNew}} to have both.

Going back keeps today's work as a version too, so nothing is lost. {{manage-projects:versions.keep}} gives the present state a name. A version with a name stays until you delete it. {{manage-projects:versions.rename}} gives one in the list a name later.

## Take a project to another computer {#file}

1. Press {{key:saveFile}}, or open {{top-bar:words.project}} at the top and press {{manage-projects:menu.save}}.
2. Choose a place. The file ends in `.miltiadis`.
3. On the other computer, open {{manage-projects:menu.projects}} and press {{manage-projects:projects.openFile}}.

The next time, {{key:saveFile}} writes to the same file. {{manage-projects:menu.saveAs}} takes another.

The file holds the project and the name of the map pack, not the pack itself and not your [map sheets](#sheets/kept). Copy the folder of the pack as well, and [mostly](#sheets/kept) the sheets come along.

## If something is wrong {#wrong}

| The application says | What to do |
|---|---|
| {{manage-projects:saved.failed}} | Press it to try again. Free some space on the disk |
| {{manage-projects:foreignFile.title}} | Someone else may have saved the file. Save to another file, or replace it if you are sure |
| {{manage-projects:opened.older}} | The last state was damaged. Look in {{manage-projects:menu.versions}} |
| {{manage-projects:refused.newerSchema}} | Install the newer application on this computer |
