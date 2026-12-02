CREATE TABLE app_settings (
    setting_key VARCHAR(190) NOT NULL PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at DATETIME NOT NULL
);

INSERT INTO app_settings (setting_key, setting_value, updated_at)
VALUES ('chatbot.enabled', 'true', CURRENT_TIMESTAMP);
