export declare const safetyTools: ({
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            severity: {
                type: string;
                description: string;
            };
            area: {
                type: string;
                description: string;
            };
            postcode?: undefined;
            date?: undefined;
            name?: undefined;
            query?: undefined;
            limit?: undefined;
            charity_number?: undefined;
        };
        required?: undefined;
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            postcode: {
                type: string;
                description: string;
            };
            date: {
                type: string;
                description: string;
            };
            severity?: undefined;
            area?: undefined;
            name?: undefined;
            query?: undefined;
            limit?: undefined;
            charity_number?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            postcode: {
                type: string;
                description: string;
            };
            name: {
                type: string;
                description: string;
            };
            severity?: undefined;
            area?: undefined;
            date?: undefined;
            query?: undefined;
            limit?: undefined;
            charity_number?: undefined;
        };
        required?: undefined;
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            query: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            severity?: undefined;
            area?: undefined;
            postcode?: undefined;
            date?: undefined;
            name?: undefined;
            charity_number?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            charity_number: {
                type: string;
                description: string;
            };
            severity?: undefined;
            area?: undefined;
            postcode?: undefined;
            date?: undefined;
            name?: undefined;
            query?: undefined;
            limit?: undefined;
        };
        required: string[];
    };
})[];
export declare function handleSafetyTool(name: string, args: any): Promise<string>;
