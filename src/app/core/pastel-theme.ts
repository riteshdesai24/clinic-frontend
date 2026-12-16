import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

export const PastelClinicPreset = definePreset(Aura, {
    semantic: {
        primary: {
            50: '#eff6ff',
            100: '#dbeafe',
            200: '#bfdbfe',
            300: '#93c5fd',
            400: '#60a5fa',
            500: '#3b82f6',
            600: '#1e5f99',
            700: '#164670',
            800: '#0f2942',
            900: '#0b1d30',
            950: '#081524'
        },
        focusRing: {
            width: '2px',
            style: 'solid',
            color: '#1e5f99',
            offset: '2px'
        },
        colorScheme: {
            light: {
                primary: {
                    color: '#1e5f99',
                    contrastColor: '#ffffff',
                    hoverColor: '#164670',
                    activeColor: '#0f2942'
                },
                highlight: {
                    background: '#dbeafe',
                    focusBackground: '#bfdbfe',
                    color: '#0f2942',
                    focusColor: '#0f2942'
                },
                surface: {
                    0: '#ffffff',
                    50: '#f6f8fc',
                    100: '#f1f5fb',
                    200: '#e2eaf5',
                    300: '#cbd8ec',
                    400: '#94a8c4',
                    500: '#64748b',
                    600: '#475569',
                    700: '#334155',
                    800: '#1e293b',
                    900: '#0f172a',
                    950: '#08101e'
                }
            }
        }
    },
    components: {
        button: {
            colorScheme: {
                light: {
                    root: {
                        primary: {
                            background: '#c9e0fe',
                            hoverBackground: '#b2d2fd',
                            activeBackground: '#9ac3fb',
                            borderColor: '#9ec4f8',
                            hoverBorderColor: '#7fb0f4',
                            activeBorderColor: '#669ef0',
                            color: '#0f2942',
                            hoverColor: '#0b1d30',
                            activeColor: '#0b1d30'
                        },
                        secondary: {
                            background: '#ede9fe',
                            hoverBackground: '#e0d9fd',
                            activeBackground: '#d2c7fb',
                            borderColor: '#d8cef9',
                            hoverBorderColor: '#c3b5f5',
                            activeBorderColor: '#b09ef1',
                            color: '#2e1d63',
                            hoverColor: '#23154d',
                            activeColor: '#23154d'
                        },
                        success: {
                            background: '#d5f5e5',
                            hoverBackground: '#bfeeda',
                            activeBackground: '#a8e6cc',
                            borderColor: '#a7e2c7',
                            hoverBorderColor: '#8cd4b5',
                            activeBorderColor: '#72c5a2',
                            color: '#114b34',
                            hoverColor: '#0c3826',
                            activeColor: '#0c3826'
                        },
                        warn: {
                            background: '#fef0c7',
                            hoverBackground: '#fde6a3',
                            activeBackground: '#fcd97f',
                            borderColor: '#f8d784',
                            hoverBorderColor: '#f3c659',
                            activeBorderColor: '#eab338',
                            color: '#6b3410',
                            hoverColor: '#4f2509',
                            activeColor: '#4f2509'
                        },
                        danger: {
                            background: '#ffe0e5',
                            hoverBackground: '#ffcbd4',
                            activeBackground: '#ffb6c3',
                            borderColor: '#fbbac5',
                            hoverBorderColor: '#f69aa9',
                            activeBorderColor: '#ef7b8f',
                            color: '#881337',
                            hoverColor: '#680b28',
                            activeColor: '#680b28'
                        }
                    },
                    text: {
                        primary: {
                            hoverBackground: '#eff6ff',
                            activeBackground: '#dbeafe',
                            color: '#164670'
                        },
                        secondary: {
                            hoverBackground: '#f1f5fb',
                            activeBackground: '#e2eaf5',
                            color: '#334155'
                        },
                        danger: {
                            hoverBackground: '#fff1f3',
                            activeBackground: '#ffe0e5',
                            color: '#881337'
                        }
                    },
                    outlined: {
                        primary: {
                            hoverBackground: '#eff6ff',
                            activeBackground: '#dbeafe',
                            borderColor: '#b7cff0',
                            color: '#164670'
                        },
                        secondary: {
                            hoverBackground: '#f1f5fb',
                            activeBackground: '#e2eaf5',
                            borderColor: '#cbd8ec',
                            color: '#334155'
                        }
                    }
                }
            }
        },
        tabs: {
            colorScheme: {
                light: {
                    tab: {
                        activeColor: '#164670',
                        activeBorderColor: '#3b82f6'
                    },
                    activeBar: {
                        background: '#3b82f6'
                    }
                }
            }
        },
        checkbox: {
            colorScheme: {
                light: {
                    root: {
                        checkedBackground: '#c9e0fe',
                        checkedHoverBackground: '#b2d2fd',
                        checkedBorderColor: '#4a89dc',
                        checkedHoverBorderColor: '#1e5f99'
                    },
                    icon: {
                        checkedColor: '#0f2942',
                        checkedHoverColor: '#0b1d30'
                    }
                }
            }
        },
        radiobutton: {
            colorScheme: {
                light: {
                    root: {
                        checkedBackground: '#c9e0fe',
                        checkedHoverBackground: '#b2d2fd',
                        checkedBorderColor: '#4a89dc',
                        checkedHoverBorderColor: '#1e5f99'
                    },
                    icon: {
                        checkedColor: '#0f2942',
                        checkedHoverColor: '#0b1d30'
                    }
                }
            }
        }
    }
});
