# Framework learning and plugins

Built-in adapters implement framework-specific behavior. The framework learner provides a smaller starting point when Python GUI examples use an unrecognized import module.

The learner reads a bounded set of Python files and observes assigned widget constructors, simple parent relationships, literal text and certain `add…` methods. It stores a versioned, validated JSON description and registers an importer in the adapter registry. It does not execute the sample source or generated plugin code.

A learned plugin is a **static approximation**. It does not learn runtime callbacks, arbitrary layouts, graphics rendering, live editing, source patches or export. Use a purpose-built adapter for those capabilities. Source refresh and automatic source synchronization are disabled for learned plugins; reimport the project after source changes.

Plugins are stored in the current browser or desktop origin's local storage. Download the JSON from the learning dialog to back it up or import it on another installation. The existing [plugin SDK](../reference/plugin_sdk.md) describes the programmable adapter interface for contributors.
