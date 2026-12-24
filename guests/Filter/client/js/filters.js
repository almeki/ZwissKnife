/* Filter — filter and action definitions. `cb` is the host filter name in TA_FILTERS. */
var TA_DEFAULT_LABEL_COLORS = ["#B53838", "#E4D84C", "#A9CBC7", "#E5BCC9", "#A9A9CA", "#E7C19E", "#B3C7B3", "#677DE0", "#4AA44C", "#8E2C9A", "#E8920D", "#7F452A", "#F46DD6", "#3DA2A5", "#A89677", "#1E401E"];
var TA_DEFAULT_LABEL_NAMES = ["Red", "Yellow", "Aqua", "Pink", "Lavender", "Peach", "Sea Foam", "Blue", "Green", "Purple", "Orange", "Brown", "Fuchsia", "Cyan", "Sandstone", "Dark Green"];

var TA_TABS = [
    {
        id: "type",
        name: "Type",
        items: [
            { cb: "text", icon: "text", label: "Text", tip: "Text layers" },
            { cb: "shape", icon: "shape", label: "Shape", tip: "Shape layers" },
            { cb: "solid", icon: "solid", label: "Solid", tip: "Solids (not nulls or adjustment layers)" },
            { cb: "nullLayer", icon: "nullLayer", label: "Null", tip: "Null objects" },
            { cb: "adjustment", icon: "adjustment", label: "Adjustment", tip: "Adjustment layers" },
            { cb: "camera", icon: "camera", label: "Camera", tip: "Cameras" },
            { cb: "light", icon: "light", label: "Light", tip: "Lights" },
            { cb: "comp", icon: "comp", label: "Precomp", tip: "Layers whose source is a composition" },
            { cb: "image", icon: "image", label: "Image", tip: "Still footage: JPG, PNG, TIFF and other images" },
            { cb: "video", icon: "video", label: "Video", tip: "Moving footage with video" },
            { cb: "audio", icon: "audio", label: "Audio", tip: "Layers with audio switched on" },
            { cb: "illustrator", icon: "illustrator", label: "Illustrator", tip: "AI, EPS and PDF footage" },
            { cb: "photoshop", icon: "photoshop", label: "Photoshop", tip: "PSD and PSB footage" },
            { cb: "guide", icon: "guide", label: "Guide", tip: "Guide layers" },
            { cb: "rect", icon: "rect", label: "Rectangle", tip: "Shape layers containing a rectangle" },
            { cb: "ellipse", icon: "ellipse", label: "Ellipse", tip: "Shape layers containing an ellipse" },
            { cb: "triangle", icon: "triangle", label: "Triangle", tip: "Shape layers containing a 3-point polygon" },
            { cb: "polygon", icon: "polygon", label: "Polygon", tip: "Shape layers containing a polygon other than a triangle" },
            { cb: "star", icon: "star", label: "Star", tip: "Shape layers containing a star" },
            { cb: "path", icon: "path", label: "Path", tip: "Shape layers containing a drawn path" },
            { cb: "matteChild", icon: "matteChild", label: "Matted", tip: "Layers that use a track matte" },
            { cb: "matteParent", icon: "matteParent", label: "Track Matte", tip: "Layers used as a track matte" },
            { cb: "matteInverted", icon: "matteInverted", label: "Inverted Matte", tip: "Layers that use an inverted track matte (Alpha or Luma Inverted)" }
        ]
    },
    {
        id: "attr",
        name: "Attributes",
        items: [
            { cb: "keyframes", icon: "keyframes", label: "Keyframes", tip: "Any property has keyframes (markers ignored)" },
            { cb: "solo", icon: "solo", label: "Solo", tip: "Solo switch on" },
            { cb: "selected", icon: "select", label: "Selected", tip: "Selected in the timeline" },
            { cb: "notShy", icon: "unshy", label: "Visible in Timeline", tip: "Layers that are not shy" },
            { cb: "shy", icon: "shy", label: "Hidden in Timeline", tip: "Shy layers" },
            { cb: "expression", icon: "exprOn", label: "Expressions", tip: "Any property has an enabled expression" },
            { cb: "locked", icon: "lock", label: "Locked", tip: "Locked layers" },
            { cb: "visible", icon: "show", label: "Visible", tip: "Video switch on. Alt-click for hidden layers" },
            { cb: "parented", icon: "parented", label: "Has Parent", tip: "Layers linked to a parent" },
            { cb: "orphan", icon: "orphan", label: "No Parent", tip: "Layers without a parent" },
            { cb: "isParent", icon: "isParent", label: "Is Parent", tip: "Layers that other layers are parented to" },
            { cb: "masks", icon: "masks", label: "Masks", tip: "Layers with masks" },
            { cb: "effects", icon: "fxOn", label: "Effects", tip: "Layers with effects" },
            { cb: "threeD", icon: "threeD", label: "3D", tip: "3D layers" },
            { cb: "motionBlur", icon: "motionBlur", label: "Motion Blur", tip: "Motion blur switch on" },
            { cb: "collapse", icon: "collapse", label: "Collapse", tip: "Collapse transformations / continuously rasterize on" },
            { cb: "fill", icon: "fill", label: "Fill", tip: "Shapes with an enabled fill, text with fill, solids" },
            { cb: "stroke", icon: "stroke", label: "Stroke", tip: "Shapes with an enabled stroke, text with stroke" },
            { cb: "comment", icon: "comment", label: "Comment", tip: "Layers with a comment" },
            { cb: "atStart", icon: "atStart", label: "At Comp Start", tip: "Layer is on screen at 0 s" },
            { cb: "atEnd", icon: "atEnd", label: "At Comp End", tip: "Layer reaches the end of the comp" },
            { cb: "atTime", icon: "atTime", label: "At Playhead", tip: "Layer is on screen at the current time" },
            { cb: "inWorkArea", icon: "inWorkArea", label: "In Work Area", tip: "Layer overlaps the work area" }
        ]
    },
    {
        id: "label",
        name: "Label",
        items: []
    },
    {
        id: "blend",
        name: "Blend",
        layout: "list",
        items: [
            [["NORMAL", "Normal"], ["DISSOLVE", "Dissolve"], ["DANCING_DISSOLVE", "Dancing Dissolve"]],
            [["DARKEN", "Darken"], ["MULTIPLY", "Multiply"], ["COLOR_BURN", "Color Burn"], ["CLASSIC_COLOR_BURN", "Classic Color Burn"],
                ["LINEAR_BURN", "Linear Burn"], ["DARKER_COLOR", "Darker Color"]],
            [["ADD", "Add"], ["LIGHTEN", "Lighten"], ["SCREEN", "Screen"], ["COLOR_DODGE", "Color Dodge"],
                ["CLASSIC_COLOR_DODGE", "Classic Color Dodge"], ["LINEAR_DODGE", "Linear Dodge"], ["LIGHTER_COLOR", "Lighter Color"]],
            [["OVERLAY", "Overlay"], ["SOFT_LIGHT", "Soft Light"], ["HARD_LIGHT", "Hard Light"], ["LINEAR_LIGHT", "Linear Light"],
                ["VIVID_LIGHT", "Vivid Light"], ["PIN_LIGHT", "Pin Light"], ["HARD_MIX", "Hard Mix"]],
            [["DIFFERENCE", "Difference"], ["CLASSIC_DIFFERENCE", "Classic Difference"], ["EXCLUSION", "Exclusion"],
                ["SUBTRACT", "Subtract"], ["DIVIDE", "Divide"]],
            [["HUE", "Hue"], ["SATURATION", "Saturation"], ["COLOR", "Color"], ["LUMINOSITY", "Luminosity"]],
            [["STENCIL_ALPHA", "Stencil Alpha"], ["STENCIL_LUMA", "Stencil Luma"], ["SILHOUETTE_ALPHA", "Silhouette Alpha"],
                ["SILHOUETTE_LUMA", "Silhouette Luma"]],
            [["ALPHA_ADD", "Alpha Add"], ["LUMINESCENT_PREMUL", "Luminescent Premul"]]
        ].reduce(function (all, modes, group) {
            return all.concat(modes.map(function (m) {
                return { cb: "blend", arg: m[0], label: m[1], group: group, tip: "Layers in " + m[1] + " mode" };
            }));
        }, [])
    }
];

var TA_ACTION_LIST = [
    { action: "select", icon: "select", label: "Select", tip: "Select only the matching layers (locked ones are skipped)" },
    { action: "deselect", icon: "deselect", label: "Deselect", tip: "Deselect the matching layers" },
    { action: "lock", icon: "lock", label: "Lock", tip: "Lock the matching layers" },
    { action: "unlock", icon: "unlock", label: "Unlock", tip: "Unlock the matching layers" },
    { action: "precomp", icon: "comp", label: "Precomp", tip: "Open Pre-compose for the matching layers" },
    { action: "unshy", icon: "unshy", label: "Show in Timeline", tip: "Turn shy off" },
    { action: "shy", icon: "shy", label: "Hide in Timeline", tip: "Make the matching layers shy" },
    { action: "remove", icon: "remove", label: "Delete", tip: "Delete the matching layers", danger: true },
    { action: "show", icon: "show", label: "Show", tip: "Turn the video switch on" },
    { action: "hide", icon: "hide", label: "Hide", tip: "Turn the video switch off" },
    { action: "solo", icon: "solo", label: "Solo", tip: "Solo the matching layers" },
    { action: "unsolo", icon: "unsolo", label: "Unsolo", tip: "Turn solo off" },
    { action: "duplicate", icon: "duplicate", label: "Duplicate", tip: "Duplicate the matching layers" },
    { action: "rename", icon: "rename", label: "Rename", tip: "Rename by type: Shape 01, Text 01, …" },
    { action: "top", icon: "top", label: "Move to Top", tip: "Move to the top, keeping their order" },
    { action: "bottom", icon: "bottom", label: "Move to Bottom", tip: "Move to the bottom, keeping their order" },
    { action: "split", icon: "split", label: "Split", tip: "Split the matching layers at the playhead" },
    { action: "exprOn", icon: "exprOn", label: "Enable Expressions", tip: "Enable every expression on the matching layers" },
    { action: "exprOff", icon: "exprOff", label: "Disable Expressions", tip: "Disable every expression on the matching layers" },
    { action: "fill", icon: "fill", label: "Fill Color", tip: "Pick a color and apply it as fill to shapes, text and solids" },
    { action: "stroke", icon: "stroke", label: "Stroke Color", tip: "Pick a color and apply it as stroke to shapes and text" },
    { action: "fxOn", icon: "fxOn", label: "Enable Effects", tip: "Turn effects on" },
    { action: "fxOff", icon: "fxOff", label: "Disable Effects", tip: "Turn effects off" }
];
