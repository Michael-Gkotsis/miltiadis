# Projects and versions

A project holds the lines of sight, profiles and viewsheds that you [keep on the map](#terrain/keep), with their names. It is saved on this computer as you work, named or not.

> Ways, areas, rings and texts that you draw are not part of the project in this version. They go when you close the application.

## Name your project {#name}

1. In the bar at the top, press the name of the project. A project without a name says {{manage-projects:unnamed}}.
2. Choose {{manage-projects:menu.details}}.
3. Type the name, and press {{manage-projects:details.apply}}.

## Open another project {#open}

1. Press {{key:projects}}, or choose {{manage-projects:menu.projects}} in the menu of the project.
2. Find the project and press {{manage-projects:projects.open}}.

{{start:projects}}

A project remembers its map pack. If another pack is open, the application says so. Your work stays at the same places.

## Undo {#undo}

{{key:undo}} takes the last change of the project back and {{key:redo}} brings it again. While you draw, {{key:undo}} takes the last point instead. A finished drawing is not undone this way: choose it and delete it.

## Go back to an earlier version {#versions}

The application keeps a version every 30 minutes of work, and one when a project is closed.

1. In the menu of the project, choose {{manage-projects:menu.versions}}.
2. Choose a version in the list.
3. Press the button that goes back to it, or {{manage-projects:versions.openAsNew}} to have both.

Going back keeps today's work as a version too, so nothing is lost. {{manage-projects:versions.keep}} gives the present state a name. A version with a name stays until you delete it.

## Take a project to another computer {#file}

1. Press {{key:saveFile}}, or choose {{manage-projects:menu.save}}.
2. Choose a place. The file ends in `.miltiadis`.
3. On the other computer, open {{manage-projects:menu.projects}} and press {{manage-projects:projects.openFile}}.

The file holds the project and the name of the map pack. It holds neither the pack itself nor, in this version, your drawings. Copy the pack as well.

## If something is wrong {#wrong}

| The application says | What to do |
|---|---|
| {{manage-projects:saved.failed}} | Press it to try again. Free some space on the disk |
| {{manage-projects:foreignFile.title}} | Someone else may have saved the file. Save to another file, or replace it if you are sure |
| {{manage-projects:opened.older}} | The last state was damaged. Look in {{manage-projects:menu.versions}} |
| {{manage-projects:refused.newerSchema}} | Install the newer application on this computer |
